"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const employee_routes_1 = __importDefault(require("./routes/employee.routes"));
const auth_1 = require("./middleware/auth");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/employees', employee_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 1: EMPLOYEES & ROLES VERIFICATION SUITE ===');
    await runCase('Canonical role mapping prevents HR Intern / non-Director escalation', () => {
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Managing Director', { allowDirector: true }), 'Super Admin');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Managing Director', { allowDirector: false }), 'Project Manager');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('HR Lead (Manager (HR))', { department: 'Human Resources' }), 'HR Manager');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('HR Intern (Intern)', { department: 'Human Resources', employmentType: 'Intern' }), 'Intern');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Employee', { department: 'Human Resources' }), 'Team Member');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Senior Software Engineer (Employee)'), 'Team Member');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Full Stack Developer'), 'Developer');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Principal Engineer (Project Manager)'), 'Project Manager');
        strict_1.default.equal((0, auth_1.resolveCanonicalUserRole)('Team Lead'), 'Project Manager');
    });
    // In-memory stub records for route RBAC, duplicate, KYC masking, and User sync tests
    const directorUser = {
        id: 'usr-dir',
        email: 'director@enterprenexsolution.com',
        role: 'Super Admin',
        name: 'Managing Director',
        employeeId: '202600000001',
        department: 'Executive Board',
        status: 'Active',
        password: 'hashed-director-pass',
        mustChangePassword: false
    };
    const hrUser = {
        id: 'usr-hr',
        email: 'hr@enterprenexsolution.com',
        role: 'HR Manager',
        name: 'HR Admin',
        employeeId: 'ZCX-MGR-0001',
        department: 'Human Resources',
        status: 'Active',
        password: 'hashed-hr-pass',
        mustChangePassword: false
    };
    const staffUser = {
        id: 'usr-dev',
        email: 'shreya@enterprenexsolution.com',
        role: 'Team Member',
        name: 'Shreya Dev',
        employeeId: 'ZCX-EMP-0002',
        department: 'Engineering',
        status: 'Active',
        password: 'hashed-staff-pass',
        mustChangePassword: false
    };
    const directorEmp = {
        id: 'emp-dir',
        employeeId: '202600000001',
        email: 'director@enterprenexsolution.com',
        name: 'Managing Director',
        role: 'Super Admin',
        department: 'Executive Board',
        status: 'Active',
        approvalStatus: 'Approved',
        salaryMonthly: 200000,
        ctcAnnual: 2400000,
        panNumber: 'ABCDE1234F',
        panDocUrl: 'https://cdn.example.com/pan-dir.pdf',
        aadhaarNumber: '123456789012',
        aadhaarDocUrl: 'https://cdn.example.com/aadhaar-dir.pdf',
        personalEmail: 'dir.personal@example.com',
        personalPhone: '+91-9999999999',
        employmentType: 'Full-time',
        skillsMatrixJson: '[]',
        educationJson: '[]',
        documentsJson: '[]'
    };
    const targetEmp = {
        id: 'emp-target',
        employeeId: 'ZCX-EMP-0099',
        email: 'target@enterprenexsolution.com',
        name: 'Target Engineer',
        role: 'Developer',
        department: 'Engineering',
        status: 'Active',
        approvalStatus: 'Approved',
        salaryMonthly: 80000,
        ctcAnnual: 960000,
        panNumber: 'PRRPS8209K',
        panDocUrl: 'https://cdn.example.com/pan-target.pdf',
        aadhaarNumber: '987654322345',
        aadhaarDocUrl: 'https://cdn.example.com/aadhaar-target.pdf',
        personalEmail: 'target.personal@example.com',
        personalPhone: '+91-9888888888',
        employmentType: 'Full-time',
        skillsMatrixJson: '[]',
        educationJson: '[]',
        documentsJson: '[]'
    };
    const userSyncUpdates = [];
    let forceDuplicateCreate = false;
    // Stub Prisma methods used by verifyActiveSessionToken & employee.routes
    db_1.prisma.user.findUnique = async ({ where }) => {
        const users = [directorUser, hrUser, staffUser];
        if (where.id)
            return users.find(u => u.id === where.id) || null;
        if (where.email)
            return users.find(u => u.email === where.email) || null;
        return null;
    };
    db_1.prisma.user.updateMany = async (args) => {
        userSyncUpdates.push(args);
        return { count: 1 };
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async ({ where }) => {
        const all = [directorEmp, targetEmp];
        const conds = where?.OR || [where];
        for (const c of conds) {
            const hit = all.find(e => (c.id && e.id === c.id) ||
                (c.employeeId && e.employeeId === c.employeeId) ||
                (c.email && e.email === c.email));
            if (hit)
                return hit;
        }
        if (forceDuplicateCreate)
            return targetEmp;
        return null;
    };
    db_1.prisma.employee.findMany = async () => [directorEmp, targetEmp];
    db_1.prisma.employee.update = async ({ where, data }) => ({
        ...targetEmp,
        ...data,
        id: where.id
    });
    db_1.prisma.auditLog.create = async () => ({ id: 'log-1' });
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/employees`;
    const dirToken = (0, auth_1.signAuthToken)(directorUser);
    const hrToken = (0, auth_1.signAuthToken)(hrUser);
    const staffToken = (0, auth_1.signAuthToken)(staffUser);
    try {
        await runCase('Unauthenticated requests return 401', async () => {
            const r1 = await fetch(baseUrl);
            strict_1.default.equal(r1.status, 401);
            const r2 = await fetch(baseUrl, { method: 'POST', body: '{}' });
            strict_1.default.equal(r2.status, 401);
        });
        await runCase('Employee/Intern role is rejected (403) from admin employee endpoints & modifying others', async () => {
            const createRes = await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
                body: JSON.stringify({ name: 'Hacker', email: 'hack@enterprenexsolution.com' })
            });
            strict_1.default.equal(createRes.status, 403);
            const approveRes = await fetch(`${baseUrl}/emp-target/approval`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
                body: JSON.stringify({ action: 'Approve' })
            });
            strict_1.default.equal(approveRes.status, 403);
            const activateRes = await fetch(`${baseUrl}/emp-target/activate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
                body: JSON.stringify({})
            });
            strict_1.default.equal(activateRes.status, 403);
            const updateOtherRes = await fetch(`${baseUrl}/emp-target`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
                body: JSON.stringify({ phone: '+91-0000000000' })
            });
            strict_1.default.equal(updateOtherRes.status, 403);
            const delRes = await fetch(`${baseUrl}/emp-target`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${staffToken}` }
            });
            strict_1.default.equal(delRes.status, 403);
        });
        await runCase('HR cannot approve onboarding, modify Director, or delete Director (403)', async () => {
            const hrApprove = await fetch(`${baseUrl}/emp-target/approval`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
                body: JSON.stringify({ action: 'Approve' })
            });
            strict_1.default.equal(hrApprove.status, 403);
            const hrEditDir = await fetch(`${baseUrl}/emp-dir`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
                body: JSON.stringify({ status: 'Inactive' })
            });
            strict_1.default.equal(hrEditDir.status, 403);
            const hrDelDir = await fetch(`${baseUrl}/emp-dir`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${hrToken}` }
            });
            strict_1.default.equal(hrDelDir.status, 403);
        });
        await runCase('Duplicate email on POST /employees returns 409 Conflict instead of overwriting', async () => {
            forceDuplicateCreate = true;
            const dupRes = await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
                body: JSON.stringify({ name: 'Target Dup', email: 'target@enterprenexsolution.com', employeeId: 'ZCX-EMP-0099' })
            });
            strict_1.default.equal(dupRes.status, 409);
            forceDuplicateCreate = false;
        });
        await runCase('GET /employees/:id masks KYC & omits salary/personal contacts based on role', async () => {
            const peerRes = await fetch(`${baseUrl}/emp-target`, {
                headers: { Authorization: `Bearer ${staffToken}` }
            });
            strict_1.default.equal(peerRes.status, 200);
            const peerJson = await peerRes.json();
            strict_1.default.equal(peerJson.employee.salaryMonthly, undefined);
            strict_1.default.equal(peerJson.employee.panNumber, undefined);
            strict_1.default.equal(peerJson.employee.aadhaarNumber, undefined);
            strict_1.default.equal(peerJson.employee.personalPhone, undefined);
            const hrRes = await fetch(`${baseUrl}/emp-target`, {
                headers: { Authorization: `Bearer ${hrToken}` }
            });
            strict_1.default.equal(hrRes.status, 200);
            const hrJson = await hrRes.json();
            strict_1.default.equal(hrJson.employee.panNumber, 'XXXXXX209K');
            strict_1.default.equal(hrJson.employee.aadhaarNumber, 'XXXX-XXXX-2345');
            strict_1.default.equal(hrJson.employee.panDocUrl, undefined);
            const dirRes = await fetch(`${baseUrl}/emp-target`, {
                headers: { Authorization: `Bearer ${dirToken}` }
            });
            strict_1.default.equal(dirRes.status, 200);
            const dirJson = await dirRes.json();
            strict_1.default.equal(dirJson.employee.panNumber, 'PRRPS8209K');
            strict_1.default.equal(dirJson.employee.panDocUrl, 'https://cdn.example.com/pan-target.pdf');
        });
        await runCase('PUT /employees/:id by Director syncs updated canonical role & status to User table', async () => {
            userSyncUpdates.length = 0;
            const res = await fetch(`${baseUrl}/emp-target`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
                body: JSON.stringify({ role: 'Engineering Manager (Project Manager)', department: 'Platform', status: 'Active' })
            });
            strict_1.default.equal(res.status, 200);
            strict_1.default.equal(userSyncUpdates.length, 1);
            strict_1.default.equal(userSyncUpdates[0].data.role, 'Project Manager');
            strict_1.default.equal(userSyncUpdates[0].data.department, 'Platform');
        });
    }
    finally {
        await new Promise(resolve => server.close(() => resolve()));
    }
    console.log(`\nALL ${passed}/${passed} MODULE 1 EMPLOYEES & ROLES TESTS PASSED`);
}
runTests().catch((err) => {
    console.error('Module 1 test failed:', err);
    process.exit(1);
});
