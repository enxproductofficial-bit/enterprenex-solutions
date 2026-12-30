"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const db_1 = require("./db");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const settings_routes_1 = __importDefault(require("./routes/settings.routes"));
const authSecurity_service_1 = require("./services/authSecurity.service");
const preferences_service_1 = require("./services/preferences.service");
const notification_service_1 = require("./services/notification.service");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/auth', auth_routes_1.default);
app.use('/api/v1/settings', settings_routes_1.default);
const runId = `t_${Date.now()}`;
const testEmails = {
    dir: `${runId}_dir@enterprenexsolution.com`,
    hr: `${runId}_hr@enterprenexsolution.com`,
    mgr: `${runId}_mgr@enterprenexsolution.com`,
    emp: `${runId}_emp@enterprenexsolution.com`
};
async function jsonReq(baseUrl, path, method = 'GET', token, body) {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const data = (await res.json().catch(() => ({})));
    return { status: res.status, data };
}
async function run() {
    let passed = 0;
    const pass = (name) => {
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PORTAL SETTINGS, 2FA, SESSIONS & RBAC INTEGRATION SUITE ===');
    const passwordPlain = 'TestPass@2026!';
    const passwordHash = await (0, authSecurity_service_1.hashPassword)(passwordPlain);
    const createdUsers = {};
    let server = null;
    let originalLeavePolicy = null;
    let originalCompanySecurity = null;
    try {
        originalLeavePolicy = await db_1.prisma.companyPolicy.findUnique({ where: { slug: 'leave' } });
        originalCompanySecurity = await db_1.prisma.portalSetting.findUnique({ where: { key: 'company_security' } });
        createdUsers.dir = await db_1.prisma.user.create({
            data: {
                email: testEmails.dir,
                password: passwordHash,
                name: 'Test Director',
                role: 'Super Admin',
                employeeId: `${runId}_01`,
                department: 'Executive Board',
                status: 'Active',
                mustChangePassword: false
            }
        });
        createdUsers.hr = await db_1.prisma.user.create({
            data: {
                email: testEmails.hr,
                password: passwordHash,
                name: 'Test HR',
                role: 'HR Manager',
                employeeId: `${runId}_02`,
                department: 'Human Resources',
                status: 'Active',
                mustChangePassword: false
            }
        });
        createdUsers.mgr = await db_1.prisma.user.create({
            data: {
                email: testEmails.mgr,
                password: passwordHash,
                name: 'Test Engineering Lead',
                role: 'Project Manager',
                employeeId: `${runId}_03`,
                department: 'Engineering',
                status: 'Active',
                mustChangePassword: false
            }
        });
        createdUsers.emp = await db_1.prisma.user.create({
            data: {
                email: testEmails.emp,
                password: passwordHash,
                name: 'Test Intern',
                role: 'Intern',
                employeeId: `${runId}_04`,
                department: 'Engineering',
                status: 'Active',
                mustChangePassword: false
            }
        });
        server = await new Promise(resolve => {
            const s = app.listen(0, () => resolve(s));
        });
        const port = server.address().port;
        const baseUrl = `http://127.0.0.1:${port}/api/v1`;
        // 1. Unauthenticated requests must be rejected
        const unauth = await jsonReq(baseUrl, '/settings/me');
        strict_1.default.equal(unauth.status, 401);
        pass('Unauthenticated access to /settings/me blocked with 401');
        // Login each role
        const dirLogin = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, { identifier: testEmails.dir, password: passwordPlain });
        const hrLogin = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, { identifier: testEmails.hr, password: passwordPlain });
        const mgrLogin = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, { identifier: testEmails.mgr, password: passwordPlain });
        const empLogin1 = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, { identifier: testEmails.emp, password: passwordPlain });
        const empLogin2 = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, { identifier: testEmails.emp, password: passwordPlain });
        strict_1.default.equal(dirLogin.status, 200);
        strict_1.default.equal(hrLogin.status, 200);
        strict_1.default.equal(mgrLogin.status, 200);
        strict_1.default.equal(empLogin1.status, 200);
        strict_1.default.equal(empLogin2.status, 200);
        const dirToken = dirLogin.data.token;
        const hrToken = hrLogin.data.token;
        const mgrToken = mgrLogin.data.token;
        const empToken1 = empLogin1.data.token;
        const empToken2 = empLogin2.data.token;
        pass('All 4 roles authenticated cleanly');
        // 2. Preference Persistence (all 10 languages, theme, regional, accessibility, notifications)
        const updatePref = await jsonReq(baseUrl, '/settings/preferences', 'PUT', empToken1, {
            language: 'te',
            theme: 'dark',
            timezone: 'America/New_York',
            dateFormat: 'MM/DD/YYYY',
            timeFormat: '24h',
            weekStart: 'Sunday',
            fontSize: 'large',
            reducedMotion: true,
            highContrast: true,
            density: 'compact',
            notifications: {
                taskAssigned: false,
                hrAnnouncements: false
            }
        });
        strict_1.default.equal(updatePref.status, 200);
        strict_1.default.equal(updatePref.data.preferences.language, 'te');
        strict_1.default.equal(updatePref.data.preferences.theme, 'dark');
        strict_1.default.equal(updatePref.data.preferences.notifications.taskAssigned, false);
        // Verify persistence across fresh /me read
        const empMe = await jsonReq(baseUrl, '/auth/me', 'GET', empToken1);
        strict_1.default.equal(empMe.status, 200);
        strict_1.default.equal(empMe.data.preferences.language, 'te');
        strict_1.default.equal(empMe.data.preferences.theme, 'dark');
        strict_1.default.equal(empMe.data.preferences.weekStart, 'Sunday');
        strict_1.default.equal(empMe.data.preferences.highContrast, true);
        pass('Language (Telugu), Dark theme, Regional & Accessibility preferences persisted in DB');
        // 3. Input Validation rejects invalid values
        const badLang = await jsonReq(baseUrl, '/settings/preferences', 'PUT', empToken1, { language: 'klingon' });
        strict_1.default.equal(badLang.status, 400);
        const badDate = await jsonReq(baseUrl, '/settings/preferences', 'PUT', empToken1, { dateFormat: 'YY.MM' });
        strict_1.default.equal(badDate.status, 400);
        pass('Invalid preference inputs rejected with 400');
        // 4. Notification filter respects disabled preference
        const skippedNotif = await (0, notification_service_1.createNotification)({
            type: 'TASK_ASSIGNED',
            title: 'Test Suppressed Task',
            message: 'Should be skipped when taskAssigned is false',
            recipientEmail: testEmails.emp
        });
        strict_1.default.equal(skippedNotif, null);
        await jsonReq(baseUrl, '/settings/preferences', 'PUT', empToken1, {
            notifications: { taskAssigned: true }
        });
        const deliveredNotif = await (0, notification_service_1.createNotification)({
            type: 'TASK_ASSIGNED',
            title: 'Test Delivered Task',
            message: 'Should deliver when taskAssigned is true',
            recipientEmail: testEmails.emp
        });
        strict_1.default.ok(deliveredNotif?.id);
        await db_1.prisma.ewmsNotification.delete({ where: { id: deliveredNotif.id } }).catch(() => { });
        pass('Notification delivery respects per-user ON/OFF notification preferences');
        // 5. Two-Factor Authentication (TOTP Setup -> Login Challenge -> Verify -> Disable)
        const setup2fa = await jsonReq(baseUrl, '/settings/2fa/setup', 'POST', empToken1);
        strict_1.default.equal(setup2fa.status, 200);
        strict_1.default.ok(setup2fa.data.manualKey);
        const secret = setup2fa.data.manualKey;
        const badVerify = await jsonReq(baseUrl, '/settings/2fa/verify-enable', 'POST', empToken1, { code: '000000' });
        strict_1.default.equal(badVerify.status, 401);
        const step = Math.floor(Date.now() / 1000 / 30);
        const validTotp = (0, preferences_service_1.generateTotpAtCounter)(secret, step);
        const enableRes = await jsonReq(baseUrl, '/settings/2fa/verify-enable', 'POST', empToken1, { code: validTotp });
        strict_1.default.equal(enableRes.status, 200);
        strict_1.default.equal(enableRes.data.preferences.twoFactorEnabled, true);
        strict_1.default.equal(enableRes.data.backupCodes.length, 8);
        // Login now demands 2FA challenge before token issuance
        const challengeLogin = await jsonReq(baseUrl, '/auth/login', 'POST', undefined, {
            identifier: testEmails.emp,
            password: passwordPlain
        });
        strict_1.default.equal(challengeLogin.status, 200);
        strict_1.default.equal(challengeLogin.data.requires2FA, true);
        strict_1.default.equal(challengeLogin.data.token, undefined);
        strict_1.default.ok(challengeLogin.data.tempToken);
        const bad2faLogin = await jsonReq(baseUrl, '/auth/verify-2fa', 'POST', undefined, {
            tempToken: challengeLogin.data.tempToken,
            code: '999999'
        });
        strict_1.default.equal(bad2faLogin.status, 401);
        const backupCode0 = enableRes.data.backupCodes[0];
        const good2faLogin = await jsonReq(baseUrl, '/auth/verify-2fa', 'POST', undefined, {
            tempToken: challengeLogin.data.tempToken,
            code: backupCode0
        });
        strict_1.default.equal(good2faLogin.status, 200);
        strict_1.default.ok(good2faLogin.data.token);
        // Disable 2FA using remaining backup code & current password
        const disableRes = await jsonReq(baseUrl, '/settings/2fa/disable', 'POST', empToken1, {
            currentPassword: passwordPlain,
            code: enableRes.data.backupCodes[1]
        });
        strict_1.default.equal(disableRes.status, 200);
        strict_1.default.equal(disableRes.data.preferences.twoFactorEnabled, false);
        pass('TOTP 2FA setup, login challenge, recovery code consumption & disable verified');
        // 6. Active Sessions & Logout From All Other Devices
        const sessionsList = await jsonReq(baseUrl, '/settings/sessions', 'GET', empToken1);
        strict_1.default.equal(sessionsList.status, 200);
        strict_1.default.ok(sessionsList.data.sessions.length >= 2);
        const logoutOthers = await jsonReq(baseUrl, '/settings/sessions/logout-others', 'POST', empToken1);
        strict_1.default.equal(logoutOthers.status, 200);
        strict_1.default.ok(logoutOthers.data.revokedCount >= 1);
        const checkToken2 = await jsonReq(baseUrl, '/settings/me', 'GET', empToken2);
        strict_1.default.equal(checkToken2.status, 403);
        const checkToken1 = await jsonReq(baseUrl, '/settings/me', 'GET', empToken1);
        strict_1.default.equal(checkToken1.status, 200);
        const loginHist = await jsonReq(baseUrl, '/settings/login-history', 'GET', empToken1);
        strict_1.default.equal(loginHist.status, 200);
        strict_1.default.ok(loginHist.data.history.length >= 3);
        pass('Active sessions, logout-others revocation & real login history verified');
        // 7. Strict RBAC Enforcement (Policies, Company Security, Department Settings, HR Overview)
        const empPolicies = await jsonReq(baseUrl, '/settings/policies', 'GET', empToken1);
        strict_1.default.equal(empPolicies.status, 200);
        strict_1.default.equal(empPolicies.data.canEdit, false);
        strict_1.default.equal(empPolicies.data.policies.length, 6);
        const empEditPolicy = await jsonReq(baseUrl, '/settings/policies/leave', 'PUT', empToken1, {
            title: 'Unauthorized Edit',
            summary: 'Should fail',
            content: 'Unauthorized employee attempted to mutate HR policy.'
        });
        strict_1.default.equal(empEditPolicy.status, 403);
        const mgrEditPolicy = await jsonReq(baseUrl, '/settings/policies/leave', 'PUT', mgrToken, {
            title: 'Unauthorized Manager Edit',
            summary: 'Should fail',
            content: 'Engineering manager cannot mutate HR company policy.'
        });
        strict_1.default.equal(mgrEditPolicy.status, 403);
        const hrEditPolicy = await jsonReq(baseUrl, '/settings/policies/leave', 'PUT', hrToken, {
            title: 'Leave Policy',
            summary: originalLeavePolicy?.summary || 'Updated leave policy summary.',
            content: (originalLeavePolicy?.content || 'Leave policy updated cleanly.') + '\n\n(Verified update test)'
        });
        strict_1.default.equal(hrEditPolicy.status, 200);
        // Company Security (Director only)
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/company-security', 'PUT', hrToken, { sessionTimeoutMinutes: 60 })).status, 403);
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/company-security', 'PUT', empToken1, { sessionTimeoutMinutes: 60 })).status, 403);
        const dirSecSave = await jsonReq(baseUrl, '/settings/company-security', 'PUT', dirToken, {
            sessionTimeoutMinutes: 720,
            passwordExpiryDays: 90,
            auditRetentionDays: 365
        });
        strict_1.default.equal(dirSecSave.status, 200);
        // Department Settings (Manager own dept allowed, other dept 403, Employee 403)
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/department', 'PUT', empToken1, { department: 'Engineering' })).status, 403);
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/department', 'PUT', mgrToken, { department: 'Finance' })).status, 403);
        const mgrDeptSave = await jsonReq(baseUrl, '/settings/department', 'PUT', mgrToken, {
            department: 'Engineering',
            defaultShiftStart: '10:00',
            defaultShiftEnd: '19:00',
            weeklyReviewDay: 'Friday'
        });
        strict_1.default.equal(mgrDeptSave.status, 200);
        // HR Overview (HR & Director only)
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/hr-overview', 'GET', empToken1)).status, 403);
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/hr-overview', 'GET', mgrToken)).status, 403);
        strict_1.default.equal((await jsonReq(baseUrl, '/settings/hr-overview', 'GET', hrToken)).status, 200);
        pass('Strict backend RBAC checks verified across Employee, Manager, HR, and Director');
        console.log(`\nALL ${passed} PORTAL SETTINGS & RBAC INTEGRATION CHECKS PASSED.`);
    }
    finally {
        if (server) {
            await new Promise(resolve => server.close(() => resolve()));
        }
        const userIds = Object.values(createdUsers).map((u) => u.id);
        if (userIds.length > 0) {
            await db_1.prisma.revokedToken.deleteMany({ where: { userId: { in: userIds } } }).catch(() => { });
            await db_1.prisma.userSession.deleteMany({ where: { userId: { in: userIds } } }).catch(() => { });
            await db_1.prisma.loginEvent.deleteMany({ where: { userId: { in: userIds } } }).catch(() => { });
            await db_1.prisma.userPreference.deleteMany({ where: { userId: { in: userIds } } }).catch(() => { });
            await db_1.prisma.user.deleteMany({ where: { id: { in: userIds } } }).catch(() => { });
        }
        await db_1.prisma.portalSetting.deleteMany({ where: { key: 'dept::engineering' } }).catch(() => { });
        await db_1.prisma.auditLog.deleteMany({
            where: { actor: { in: ['Test Director', 'Test HR', 'Test Engineering Lead', 'Test Intern'] } }
        }).catch(() => { });
        if (originalLeavePolicy) {
            await db_1.prisma.companyPolicy.update({
                where: { slug: 'leave' },
                data: {
                    title: originalLeavePolicy.title,
                    summary: originalLeavePolicy.summary,
                    content: originalLeavePolicy.content,
                    version: originalLeavePolicy.version,
                    updatedBy: originalLeavePolicy.updatedBy,
                    updatedByRole: originalLeavePolicy.updatedByRole
                }
            }).catch(() => { });
        }
        if (originalCompanySecurity) {
            await db_1.prisma.portalSetting.upsert({
                where: { key: 'company_security' },
                update: {
                    payloadJson: originalCompanySecurity.payloadJson,
                    updatedBy: originalCompanySecurity.updatedBy,
                    updatedByRole: originalCompanySecurity.updatedByRole
                },
                create: originalCompanySecurity
            }).catch(() => { });
        }
        else {
            await db_1.prisma.portalSetting.deleteMany({ where: { key: 'company_security' } }).catch(() => { });
        }
        await db_1.prisma.$disconnect();
    }
}
run().catch(err => {
    console.error('TEST FAILURE:', err);
    process.exit(1);
});
