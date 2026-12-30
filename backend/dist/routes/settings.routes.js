"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const authSecurity_service_1 = require("../services/authSecurity.service");
const preferences_service_1 = require("../services/preferences.service");
const router = (0, express_1.Router)();
router.use(auth_1.authenticateToken);
const getClientIp = (req) => {
    const forwarded = req.headers['x-forwarded-for'];
    return typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.ip || req.socket.remoteAddress || '127.0.0.1';
};
const getCompanySecurityPayload = async () => {
    const row = await db_1.prisma.portalSetting.findUnique({ where: { key: 'company_security' } });
    if (!row)
        return { ...preferences_service_1.DEFAULT_COMPANY_SECURITY_CONFIG };
    try {
        return { ...preferences_service_1.DEFAULT_COMPANY_SECURITY_CONFIG, ...JSON.parse(row.payloadJson) };
    }
    catch {
        return { ...preferences_service_1.DEFAULT_COMPANY_SECURITY_CONFIG };
    }
};
const getDepartmentPayload = async (department) => {
    const cleanDept = (department || 'General').trim();
    const key = `dept::${cleanDept.toLowerCase()}`;
    const row = await db_1.prisma.portalSetting.findUnique({ where: { key } });
    const defaults = (0, preferences_service_1.getDefaultDepartmentSettings)(cleanDept);
    if (!row)
        return defaults;
    try {
        return { ...defaults, ...JSON.parse(row.payloadJson), department: cleanDept };
    }
    catch {
        return defaults;
    }
};
const buildPermissionsSummary = (user) => {
    const director = (0, auth_1.isDirectorUser)(user);
    const hr = (0, auth_1.isHrUser)(user);
    const manager = (0, auth_1.isManagerUser)(user);
    const finance = (0, auth_1.isFinanceUser)(user);
    const scopes = ['Personal Workspace Preferences', 'Account Security & 2FA', 'Read Company Policies'];
    if (director) {
        scopes.push('Company-Wide Settings & Security Governance', 'Edit Corporate Policies & Employee Handbook', 'Cross-Department Oversight & Approval', 'Full Audit, Payroll & Financial Control');
    }
    else {
        if (hr) {
            scopes.push('HR Governance & Employee Compliance Overview', 'Edit Corporate Policies & Employee Handbook');
        }
        if (manager) {
            scopes.push(`${user.department || 'Department'} Settings & Team Supervision`);
        }
        if (finance) {
            scopes.push('GST Invoicing & Financial Reporting');
        }
    }
    return {
        scopeLevel: director
            ? 'Director / Super Admin'
            : hr
                ? 'HR Administration'
                : manager
                    ? 'Department Head'
                    : 'Employee / Intern',
        canEditCompanySecurity: director,
        canEditCompanyPolicies: director || hr,
        canViewHrComplianceOverview: director || hr,
        canEditDepartmentSettings: director || manager,
        scopes
    };
};
// GET /api/v1/settings/me
router.get('/me', async (req, res) => {
    try {
        const authUser = req.user;
        const dbUser = await db_1.prisma.user.findUnique({
            where: { id: authUser.id },
            select: {
                id: true,
                name: true,
                email: true,
                employeeId: true,
                role: true,
                department: true,
                lastLogin: true,
                status: true
            }
        });
        if (!dbUser) {
            res.status(404).json({ error: 'Authenticated user record not found.' });
            return;
        }
        const pref = await (0, preferences_service_1.getOrCreateUserPreference)(dbUser.id);
        const companySecurity = await getCompanySecurityPayload();
        const director = (0, auth_1.isDirectorUser)(dbUser);
        const hr = (0, auth_1.isHrUser)(dbUser);
        const manager = (0, auth_1.isManagerUser)(dbUser);
        const departmentSettings = manager
            ? await getDepartmentPayload(dbUser.department || 'General')
            : null;
        res.json({
            preferences: (0, preferences_service_1.sanitizePreferenceRecord)(pref),
            sessionInfo: {
                name: dbUser.name,
                employeeId: dbUser.employeeId || 'N/A',
                email: dbUser.email,
                role: dbUser.role,
                department: dbUser.department || 'General',
                lastLogin: dbUser.lastLogin ? dbUser.lastLogin.toISOString() : null,
                timezone: pref.timezone || 'Asia/Kolkata',
                currentSessionJti: authUser.jti || null,
                permissionsSummary: buildPermissionsSummary(dbUser)
            },
            roleAccess: {
                isDirector: director,
                isHr: hr,
                isManager: manager,
                isEmployee: !director && !hr && !manager
            },
            companySecurity: director
                ? companySecurity
                : {
                    enforceTwoFactorForAdmins: companySecurity.enforceTwoFactorForAdmins,
                    allowEmployeeThemeChange: companySecurity.allowEmployeeThemeChange,
                    allowEmployeeLanguageChange: companySecurity.allowEmployeeLanguageChange
                },
            departmentSettings
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load portal settings: ' + error.message });
    }
});
// PUT /api/v1/settings/preferences
router.put('/preferences', async (req, res) => {
    try {
        const authUser = req.user;
        const existing = await (0, preferences_service_1.getOrCreateUserPreference)(authUser.id);
        const companySecurity = await getCompanySecurityPayload();
        const isDir = (0, auth_1.isDirectorUser)(authUser);
        const body = req.body || {};
        const updates = {};
        if (body.language !== undefined) {
            if (!preferences_service_1.SUPPORTED_LANGUAGES.includes(body.language)) {
                res.status(400).json({ error: `Unsupported language code "${body.language}".` });
                return;
            }
            if (!isDir && !companySecurity.allowEmployeeLanguageChange && body.language !== existing.language) {
                res.status(403).json({ error: 'Company security policy currently locks system language changes to English/admin default.' });
                return;
            }
            updates.language = body.language;
        }
        if (body.theme !== undefined) {
            if (!preferences_service_1.SUPPORTED_THEMES.includes(body.theme)) {
                res.status(400).json({ error: `Unsupported theme "${body.theme}". Use light or dark.` });
                return;
            }
            if (!isDir && !companySecurity.allowEmployeeThemeChange && body.theme !== existing.theme) {
                res.status(403).json({ error: 'Company security policy currently locks appearance theme changes.' });
                return;
            }
            updates.theme = body.theme;
        }
        if (body.timezone !== undefined) {
            const tz = String(body.timezone).trim();
            if (!preferences_service_1.SUPPORTED_TIMEZONES.includes(tz)) {
                // Also verify valid IANA timezone via Intl as safety check
                try {
                    Intl.DateTimeFormat(undefined, { timeZone: tz });
                }
                catch {
                    res.status(400).json({ error: `Invalid timezone "${tz}".` });
                    return;
                }
            }
            updates.timezone = tz;
        }
        if (body.dateFormat !== undefined) {
            if (!preferences_service_1.SUPPORTED_DATE_FORMATS.includes(body.dateFormat)) {
                res.status(400).json({ error: 'Invalid date format. Allowed: DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD.' });
                return;
            }
            updates.dateFormat = body.dateFormat;
        }
        if (body.timeFormat !== undefined) {
            if (!preferences_service_1.SUPPORTED_TIME_FORMATS.includes(body.timeFormat)) {
                res.status(400).json({ error: 'Invalid time format. Allowed: 12h or 24h.' });
                return;
            }
            updates.timeFormat = body.timeFormat;
        }
        if (body.weekStart !== undefined) {
            if (!preferences_service_1.SUPPORTED_WEEK_STARTS.includes(body.weekStart)) {
                res.status(400).json({ error: 'Invalid week start day. Allowed: Monday or Sunday.' });
                return;
            }
            updates.weekStart = body.weekStart;
        }
        if (body.fontSize !== undefined) {
            if (!preferences_service_1.SUPPORTED_FONT_SIZES.includes(body.fontSize)) {
                res.status(400).json({ error: 'Invalid font size. Allowed: small, medium, large.' });
                return;
            }
            updates.fontSize = body.fontSize;
        }
        if (body.reducedMotion !== undefined) {
            if (typeof body.reducedMotion !== 'boolean') {
                res.status(400).json({ error: 'reducedMotion must be a boolean.' });
                return;
            }
            updates.reducedMotion = body.reducedMotion;
        }
        if (body.highContrast !== undefined) {
            if (typeof body.highContrast !== 'boolean') {
                res.status(400).json({ error: 'highContrast must be a boolean.' });
                return;
            }
            updates.highContrast = body.highContrast;
        }
        if (body.density !== undefined) {
            if (!preferences_service_1.SUPPORTED_DENSITIES.includes(body.density)) {
                res.status(400).json({ error: 'Invalid density. Allowed: comfortable or compact.' });
                return;
            }
            updates.density = body.density;
        }
        if (body.notifications !== undefined) {
            if (!body.notifications || typeof body.notifications !== 'object' || Array.isArray(body.notifications)) {
                res.status(400).json({ error: 'notifications must be a key-value preference object.' });
                return;
            }
            const currentNotifs = (0, preferences_service_1.safeParseNotificationPrefs)(existing.notificationsJson);
            const nextNotifs = { ...preferences_service_1.DEFAULT_NOTIFICATION_PREFS, ...currentNotifs };
            const allowedKeys = Object.keys(preferences_service_1.DEFAULT_NOTIFICATION_PREFS);
            for (const k of allowedKeys) {
                if (k in body.notifications) {
                    if (typeof body.notifications[k] !== 'boolean') {
                        res.status(400).json({ error: `Notification toggle "${k}" must be true or false.` });
                        return;
                    }
                    nextNotifs[k] = body.notifications[k];
                }
            }
            updates.notificationsJson = JSON.stringify(nextNotifs);
        }
        const updated = await db_1.prisma.userPreference.update({
            where: { userId: authUser.id },
            data: updates
        });
        res.json({
            message: 'Preferences updated successfully.',
            preferences: (0, preferences_service_1.sanitizePreferenceRecord)(updated)
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to save preferences: ' + error.message });
    }
});
// ── TWO-FACTOR AUTHENTICATION (RFC 6238 TOTP) ──
// POST /api/v1/settings/2fa/setup
router.post('/2fa/setup', async (req, res) => {
    try {
        const authUser = req.user;
        const pref = await (0, preferences_service_1.getOrCreateUserPreference)(authUser.id);
        if (pref.twoFactorEnabled) {
            res.status(400).json({ error: 'Two-factor authentication is already enabled on your account.' });
            return;
        }
        const secretBase32 = (0, preferences_service_1.generateBase32Secret)(20);
        const encryptedPending = (0, preferences_service_1.encryptSecret)(secretBase32);
        await db_1.prisma.userPreference.update({
            where: { userId: authUser.id },
            data: { twoFactorPendingSecretEnc: encryptedPending }
        });
        const otpauthUri = (0, preferences_service_1.buildOtpAuthUri)(authUser.email, secretBase32);
        res.json({
            manualKey: secretBase32,
            otpauthUri,
            issuer: 'Enterprenex EWMS',
            accountName: authUser.email
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to initialize 2FA setup: ' + error.message });
    }
});
// POST /api/v1/settings/2fa/verify-enable
router.post('/2fa/verify-enable', async (req, res) => {
    try {
        const authUser = req.user;
        const code = String(req.body?.code || '').trim();
        if (!/^\d{6}$/.test(code)) {
            res.status(400).json({ error: 'Enter the 6-digit verification code from your authenticator app.' });
            return;
        }
        const pref = await (0, preferences_service_1.getOrCreateUserPreference)(authUser.id);
        const pendingSecret = (0, preferences_service_1.decryptSecret)(pref.twoFactorPendingSecretEnc);
        if (!pendingSecret) {
            res.status(400).json({ error: 'No active 2FA setup session found. Please generate a new setup key first.' });
            return;
        }
        if (!(0, preferences_service_1.verifyTotpCode)(pendingSecret, code)) {
            res.status(401).json({ error: 'Verification code is incorrect or expired. Please try the current 6-digit code.' });
            return;
        }
        const { plainCodes, hashes } = (0, preferences_service_1.generateBackupCodes)(8);
        const updated = await db_1.prisma.userPreference.update({
            where: { userId: authUser.id },
            data: {
                twoFactorEnabled: true,
                twoFactorSecretEnc: (0, preferences_service_1.encryptSecret)(pendingSecret),
                twoFactorPendingSecretEnc: null,
                twoFactorBackupHashesJson: JSON.stringify(hashes)
            }
        });
        await db_1.prisma.auditLog.create({
            data: {
                action: 'TWO_FACTOR_ENABLED',
                category: 'Identity & Access',
                details: `${authUser.name} (${authUser.email}) enabled TOTP Two-Factor Authentication.`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({
            message: 'Two-factor authentication has been enabled. Save your backup codes securely.',
            backupCodes: plainCodes,
            preferences: (0, preferences_service_1.sanitizePreferenceRecord)(updated)
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to enable 2FA: ' + error.message });
    }
});
// POST /api/v1/settings/2fa/disable
router.post('/2fa/disable', async (req, res) => {
    try {
        const authUser = req.user;
        const currentPassword = String(req.body?.currentPassword || '').trim();
        const code = String(req.body?.code || '').trim();
        if (!currentPassword || !code) {
            res.status(400).json({ error: 'Both your current password and a valid 6-digit authenticator (or backup) code are required.' });
            return;
        }
        const user = await db_1.prisma.user.findUnique({ where: { id: authUser.id } });
        if (!user) {
            res.status(404).json({ error: 'User not found.' });
            return;
        }
        const passwordValid = await (0, authSecurity_service_1.verifyPassword)(currentPassword, user.password);
        if (!passwordValid) {
            res.status(401).json({ error: 'Current password is incorrect.' });
            return;
        }
        const pref = await (0, preferences_service_1.getOrCreateUserPreference)(authUser.id);
        if (!pref.twoFactorEnabled || !pref.twoFactorSecretEnc) {
            res.status(400).json({ error: 'Two-factor authentication is not enabled.' });
            return;
        }
        const secret = (0, preferences_service_1.decryptSecret)(pref.twoFactorSecretEnc);
        let factorValid = Boolean(secret && (0, preferences_service_1.verifyTotpCode)(secret, code));
        if (!factorValid && pref.twoFactorBackupHashesJson) {
            try {
                const hashes = JSON.parse(pref.twoFactorBackupHashesJson);
                factorValid = hashes.includes((0, preferences_service_1.hashBackupCode)(code));
            }
            catch {
                factorValid = false;
            }
        }
        if (!factorValid) {
            res.status(401).json({ error: 'Invalid authenticator or backup recovery code.' });
            return;
        }
        const updated = await db_1.prisma.userPreference.update({
            where: { userId: authUser.id },
            data: {
                twoFactorEnabled: false,
                twoFactorSecretEnc: null,
                twoFactorPendingSecretEnc: null,
                twoFactorBackupHashesJson: null
            }
        });
        await db_1.prisma.auditLog.create({
            data: {
                action: 'TWO_FACTOR_DISABLED',
                category: 'Identity & Access',
                details: `${authUser.name} (${authUser.email}) disabled Two-Factor Authentication.`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({
            message: 'Two-factor authentication has been disabled.',
            preferences: (0, preferences_service_1.sanitizePreferenceRecord)(updated)
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to disable 2FA: ' + error.message });
    }
});
// ── ACTIVE SESSIONS & LOGIN HISTORY ──
// GET /api/v1/settings/sessions
router.get('/sessions', async (req, res) => {
    try {
        const authUser = req.user;
        // Ensure the current authenticated JWT has a tracked UserSession row
        if (authUser.jti) {
            const existingCurrent = await db_1.prisma.userSession.findUnique({ where: { jti: authUser.jti } });
            if (!existingCurrent) {
                const ua = String(req.headers['user-agent'] || 'Unknown');
                await db_1.prisma.userSession.create({
                    data: {
                        jti: authUser.jti,
                        userId: authUser.id,
                        ipAddress: getClientIp(req),
                        userAgent: ua,
                        deviceLabel: (0, preferences_service_1.parseDeviceLabel)(ua),
                        lastActiveAt: new Date(),
                        expiresAt: new Date(Date.now() + auth_1.SESSION_COOKIE_MAX_AGE_MS)
                    }
                }).catch(() => { });
            }
        }
        const now = new Date();
        const sessions = await db_1.prisma.userSession.findMany({
            where: {
                userId: authUser.id,
                revokedAt: null,
                expiresAt: { gt: now }
            },
            orderBy: { lastActiveAt: 'desc' },
            take: 30
        });
        res.json({
            sessions: sessions.map(s => ({
                id: s.id,
                deviceLabel: s.deviceLabel,
                ipAddress: s.ipAddress,
                userAgent: s.userAgent,
                lastActiveAt: s.lastActiveAt.toISOString(),
                createdAt: s.createdAt.toISOString(),
                expiresAt: s.expiresAt.toISOString(),
                isCurrent: Boolean(authUser.jti && s.jti === authUser.jti)
            }))
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch active sessions: ' + error.message });
    }
});
// DELETE /api/v1/settings/sessions/:sessionId
router.delete('/sessions/:sessionId', async (req, res) => {
    try {
        const authUser = req.user;
        const sessionId = String(req.params.sessionId || '').trim();
        const target = await db_1.prisma.userSession.findUnique({ where: { id: sessionId } });
        if (!target) {
            res.status(404).json({ error: 'Session not found.' });
            return;
        }
        if (target.userId !== authUser.id && !(0, auth_1.isDirectorUser)(authUser)) {
            res.status(403).json({ error: 'Access denied: Cannot revoke another user session.' });
            return;
        }
        if (authUser.jti && target.jti === authUser.jti) {
            res.status(400).json({ error: 'Use Logout to end your current session.' });
            return;
        }
        await db_1.prisma.$transaction([
            db_1.prisma.userSession.update({
                where: { id: target.id },
                data: { revokedAt: new Date() }
            }),
            db_1.prisma.revokedToken.upsert({
                where: { jti: target.jti },
                update: { expiresAt: target.expiresAt },
                create: { jti: target.jti, userId: target.userId, expiresAt: target.expiresAt }
            })
        ]);
        res.json({ message: 'Device session signed out.' });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to revoke session: ' + error.message });
    }
});
// POST /api/v1/settings/sessions/logout-others
router.post('/sessions/logout-others', async (req, res) => {
    try {
        const authUser = req.user;
        const currentJti = authUser.jti || '';
        const otherSessions = await db_1.prisma.userSession.findMany({
            where: {
                userId: authUser.id,
                revokedAt: null,
                ...(currentJti ? { jti: { not: currentJti } } : {})
            }
        });
        const now = new Date();
        if (otherSessions.length > 0) {
            await db_1.prisma.userSession.updateMany({
                where: {
                    id: { in: otherSessions.map(s => s.id) }
                },
                data: { revokedAt: now }
            });
            await db_1.prisma.revokedToken.createMany({
                data: otherSessions.map(s => ({
                    jti: s.jti,
                    userId: authUser.id,
                    expiresAt: s.expiresAt
                })),
                skipDuplicates: true
            });
        }
        await db_1.prisma.auditLog.create({
            data: {
                action: 'SESSIONS_LOGOUT_OTHERS',
                category: 'Identity & Access',
                details: `${authUser.name} (${authUser.email}) signed out ${otherSessions.length} other active session(s).`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({
            message: otherSessions.length > 0
                ? `Signed out ${otherSessions.length} other active device session(s).`
                : 'No other active device sessions found.',
            revokedCount: otherSessions.length
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to sign out other devices: ' + error.message });
    }
});
// GET /api/v1/settings/login-history
router.get('/login-history', async (req, res) => {
    try {
        const authUser = req.user;
        const scope = String(req.query.scope || 'me');
        if (scope === 'all' && !(0, auth_1.isDirectorUser)(authUser)) {
            res.status(403).json({ error: 'Access denied: Only Directors may query organization-wide login history.' });
            return;
        }
        const events = await db_1.prisma.loginEvent.findMany({
            where: scope === 'all'
                ? {}
                : {
                    OR: [
                        { userId: authUser.id },
                        { email: authUser.email }
                    ]
                },
            orderBy: { createdAt: 'desc' },
            take: 40
        });
        res.json({
            history: events.map(ev => ({
                id: ev.id,
                identifier: ev.identifier,
                email: ev.email,
                ipAddress: ev.ipAddress,
                deviceLabel: ev.deviceLabel,
                status: ev.status,
                reason: ev.reason,
                twoFactorUsed: ev.twoFactorUsed,
                createdAt: ev.createdAt.toISOString()
            }))
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load login history: ' + error.message });
    }
});
// ── COMPANY POLICIES & INFORMATION ──
// GET /api/v1/settings/policies (Read-Only for all staff; editable flag for HR/Director)
router.get('/policies', async (req, res) => {
    try {
        await (0, preferences_service_1.ensureDefaultCompanyPolicies)();
        const policies = await db_1.prisma.companyPolicy.findMany({
            orderBy: { createdAt: 'asc' }
        });
        const canEdit = (0, auth_1.isDirectorUser)(req.user) || (0, auth_1.isHrUser)(req.user);
        res.json({
            canEdit,
            policies: policies.map(p => ({
                id: p.id,
                slug: p.slug,
                title: p.title,
                category: p.category,
                summary: p.summary,
                content: p.content,
                version: p.version,
                updatedBy: p.updatedBy,
                updatedByRole: p.updatedByRole,
                updatedAt: p.updatedAt.toISOString()
            }))
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load company policies: ' + error.message });
    }
});
// PUT /api/v1/settings/policies/:slug (Strictly HR & Director only)
router.put('/policies/:slug', async (req, res) => {
    try {
        const authUser = req.user;
        if (!(0, auth_1.isDirectorUser)(authUser) && !(0, auth_1.isHrUser)(authUser)) {
            res.status(403).json({
                error: 'Access Denied: Only authorized HR Administration or Managing Director accounts can update company policies.'
            });
            return;
        }
        await (0, preferences_service_1.ensureDefaultCompanyPolicies)();
        const slug = String(req.params.slug || '').trim();
        const existing = await db_1.prisma.companyPolicy.findUnique({ where: { slug } });
        if (!existing) {
            res.status(404).json({ error: `Company policy "${slug}" not found.` });
            return;
        }
        const title = String(req.body?.title || existing.title).trim();
        const summary = String(req.body?.summary || existing.summary).trim();
        const content = String(req.body?.content || '').trim();
        const version = String(req.body?.version || '').trim();
        if (!title || !summary || content.length < 20) {
            res.status(400).json({ error: 'Policy title, summary, and full policy content (min 20 characters) are required.' });
            return;
        }
        // Increment version neatly if omitted
        let nextVersion = version;
        if (!nextVersion) {
            const parts = existing.version.split('.');
            const minor = Number(parts[parts.length - 1] || '0');
            nextVersion = Number.isFinite(minor) && parts.length >= 2
                ? `${parts.slice(0, -1).join('.')}.${minor + 1}`
                : `${existing.version}.1`;
        }
        const updated = await db_1.prisma.companyPolicy.update({
            where: { slug },
            data: {
                title,
                summary,
                content,
                version: nextVersion,
                updatedBy: authUser.name,
                updatedByRole: authUser.role
            }
        });
        await db_1.prisma.auditLog.create({
            data: {
                action: 'COMPANY_POLICY_UPDATED',
                category: 'Corporate Governance',
                details: `Updated company policy "${updated.title}" (${updated.slug}) to v${updated.version}.`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({
            message: `Updated "${updated.title}" (v${updated.version}).`,
            policy: {
                ...updated,
                updatedAt: updated.updatedAt.toISOString()
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update company policy: ' + error.message });
    }
});
// ── ROLE-BASED SETTINGS: DIRECTOR COMPANY SECURITY CONFIG ──
router.get('/company-security', async (req, res) => {
    if (!(0, auth_1.isDirectorUser)(req.user)) {
        res.status(403).json({ error: 'Access Denied: Only Director / Super Admin can view company-wide security settings.' });
        return;
    }
    const config = await getCompanySecurityPayload();
    res.json({ config });
});
router.put('/company-security', async (req, res) => {
    try {
        const authUser = req.user;
        if (!(0, auth_1.isDirectorUser)(authUser)) {
            res.status(403).json({ error: 'Access Denied: Only Director / Super Admin can modify company-wide security configuration.' });
            return;
        }
        const current = await getCompanySecurityPayload();
        const b = req.body || {};
        const sessionTimeoutMinutes = Number(b.sessionTimeoutMinutes ?? current.sessionTimeoutMinutes);
        const passwordExpiryDays = Number(b.passwordExpiryDays ?? current.passwordExpiryDays);
        const auditRetentionDays = Number(b.auditRetentionDays ?? current.auditRetentionDays);
        if (!Number.isFinite(sessionTimeoutMinutes) || sessionTimeoutMinutes < 15 || sessionTimeoutMinutes > 10080) {
            res.status(400).json({ error: 'Session timeout must be between 15 and 10,080 minutes.' });
            return;
        }
        if (!Number.isFinite(passwordExpiryDays) || passwordExpiryDays < 30 || passwordExpiryDays > 365) {
            res.status(400).json({ error: 'Password expiry must be between 30 and 365 days.' });
            return;
        }
        if (!Number.isFinite(auditRetentionDays) || auditRetentionDays < 30 || auditRetentionDays > 3650) {
            res.status(400).json({ error: 'Audit retention must be between 30 and 3,650 days.' });
            return;
        }
        const nextConfig = {
            enforceTwoFactorForAdmins: Boolean(b.enforceTwoFactorForAdmins ?? current.enforceTwoFactorForAdmins),
            sessionTimeoutMinutes: Math.round(sessionTimeoutMinutes),
            passwordExpiryDays: Math.round(passwordExpiryDays),
            auditRetentionDays: Math.round(auditRetentionDays),
            allowEmployeeThemeChange: b.allowEmployeeThemeChange !== undefined ? Boolean(b.allowEmployeeThemeChange) : current.allowEmployeeThemeChange,
            allowEmployeeLanguageChange: b.allowEmployeeLanguageChange !== undefined ? Boolean(b.allowEmployeeLanguageChange) : current.allowEmployeeLanguageChange,
            updatedBy: authUser.name,
            updatedAt: new Date().toISOString()
        };
        await db_1.prisma.portalSetting.upsert({
            where: { key: 'company_security' },
            update: {
                payloadJson: JSON.stringify(nextConfig),
                updatedBy: authUser.name,
                updatedByRole: authUser.role
            },
            create: {
                key: 'company_security',
                scope: 'company',
                payloadJson: JSON.stringify(nextConfig),
                updatedBy: authUser.name,
                updatedByRole: authUser.role
            }
        });
        await db_1.prisma.auditLog.create({
            data: {
                action: 'COMPANY_SECURITY_UPDATED',
                category: 'Security & Governance',
                details: `${authUser.name} updated company-wide security settings (timeout ${nextConfig.sessionTimeoutMinutes}m, password rotation ${nextConfig.passwordExpiryDays}d).`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({ message: 'Company-wide security settings saved.', config: nextConfig });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update company security config: ' + error.message });
    }
});
// ── ROLE-BASED SETTINGS: DEPARTMENT HEAD SETTINGS ──
router.get('/department', async (req, res) => {
    const authUser = req.user;
    if (!(0, auth_1.isManagerUser)(authUser)) {
        res.status(403).json({ error: 'Access Denied: Department settings are restricted to Department Heads and Directors.' });
        return;
    }
    const requestedDept = String(req.query.department || authUser.department || 'General').trim();
    const userDept = (authUser.department || 'General').trim();
    if (!(0, auth_1.isDirectorUser)(authUser) && requestedDept.toLowerCase() !== userDept.toLowerCase()) {
        res.status(403).json({ error: 'Access Denied: You can only view settings for your assigned department.' });
        return;
    }
    const config = await getDepartmentPayload(requestedDept);
    res.json({ config });
});
router.put('/department', async (req, res) => {
    try {
        const authUser = req.user;
        if (!(0, auth_1.isManagerUser)(authUser)) {
            res.status(403).json({ error: 'Access Denied: Department settings are restricted to Department Heads and Directors.' });
            return;
        }
        const userDept = (authUser.department || 'General').trim();
        const targetDept = String(req.body?.department || userDept).trim();
        if (!(0, auth_1.isDirectorUser)(authUser) && targetDept.toLowerCase() !== userDept.toLowerCase()) {
            res.status(403).json({ error: 'Access Denied: You can only update settings for your own department.' });
            return;
        }
        const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
        const current = await getDepartmentPayload(targetDept);
        const b = req.body || {};
        const defaultShiftStart = String(b.defaultShiftStart ?? current.defaultShiftStart).trim();
        const defaultShiftEnd = String(b.defaultShiftEnd ?? current.defaultShiftEnd).trim();
        const autoNotifyDeadlineHours = Number(b.autoNotifyDeadlineHours ?? current.autoNotifyDeadlineHours);
        const weeklyReviewDay = String(b.weeklyReviewDay ?? current.weeklyReviewDay).trim();
        const notes = String(b.notes ?? current.notes).slice(0, 500);
        if (!timeRe.test(defaultShiftStart) || !timeRe.test(defaultShiftEnd)) {
            res.status(400).json({ error: 'Shift times must be in valid 24-hour HH:MM format (e.g. 09:30).' });
            return;
        }
        if (!Number.isFinite(autoNotifyDeadlineHours) || autoNotifyDeadlineHours < 1 || autoNotifyDeadlineHours > 168) {
            res.status(400).json({ error: 'Deadline reminder window must be between 1 and 168 hours.' });
            return;
        }
        if (!['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].includes(weeklyReviewDay)) {
            res.status(400).json({ error: 'Invalid weekly review day selected.' });
            return;
        }
        const nextConfig = {
            department: targetDept,
            defaultShiftStart,
            defaultShiftEnd,
            requireDailyTaskStandup: Boolean(b.requireDailyTaskStandup ?? current.requireDailyTaskStandup),
            autoNotifyDeadlineHours: Math.round(autoNotifyDeadlineHours),
            weeklyReviewDay,
            notes,
            updatedBy: authUser.name,
            updatedAt: new Date().toISOString()
        };
        const key = `dept::${targetDept.toLowerCase()}`;
        await db_1.prisma.portalSetting.upsert({
            where: { key },
            update: {
                department: targetDept,
                payloadJson: JSON.stringify(nextConfig),
                updatedBy: authUser.name,
                updatedByRole: authUser.role
            },
            create: {
                key,
                scope: 'department',
                department: targetDept,
                payloadJson: JSON.stringify(nextConfig),
                updatedBy: authUser.name,
                updatedByRole: authUser.role
            }
        });
        await db_1.prisma.auditLog.create({
            data: {
                action: 'DEPARTMENT_SETTINGS_UPDATED',
                category: 'Department Operations',
                details: `${authUser.name} updated ${targetDept} operational settings (shift ${defaultShiftStart}-${defaultShiftEnd}).`,
                actor: authUser.name
            }
        }).catch(() => { });
        res.json({ message: `${targetDept} settings updated.`, config: nextConfig });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update department settings: ' + error.message });
    }
});
// ── HR COMPLIANCE & PREFERENCES OVERVIEW (HR & Director Only) ──
router.get('/hr-overview', async (req, res) => {
    try {
        const authUser = req.user;
        if (!(0, auth_1.isHrUser)(authUser) && !(0, auth_1.isDirectorUser)(authUser)) {
            res.status(403).json({ error: 'Access Denied: HR compliance preferences are restricted to HR and Director accounts.' });
            return;
        }
        const [activeUsers, allPrefs, policiesCount] = await Promise.all([
            db_1.prisma.user.count({ where: { status: 'Active' } }),
            db_1.prisma.userPreference.findMany({
                select: {
                    twoFactorEnabled: true,
                    language: true,
                    theme: true,
                    timezone: true
                }
            }),
            db_1.prisma.companyPolicy.count()
        ]);
        const twoFactorEnabledCount = allPrefs.filter(p => p.twoFactorEnabled).length;
        const languageBreakdown = {};
        for (const p of allPrefs) {
            languageBreakdown[p.language] = (languageBreakdown[p.language] || 0) + 1;
        }
        res.json({
            overview: {
                activeStaffAccounts: activeUsers,
                configuredPreferenceProfiles: allPrefs.length,
                twoFactorEnabledCount,
                publishedPoliciesCount: policiesCount,
                languageBreakdown
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to load HR overview: ' + error.message });
    }
});
exports.default = router;
