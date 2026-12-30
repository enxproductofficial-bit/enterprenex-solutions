"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const dashboard_routes_1 = __importDefault(require("./routes/dashboard.routes"));
const report_routes_1 = __importDefault(require("./routes/report.routes"));
const audit_routes_1 = __importDefault(require("./routes/audit.routes"));
const kpi_routes_1 = __importDefault(require("./routes/kpi.routes"));
const asset_routes_1 = __importDefault(require("./routes/asset.routes"));
const auth_1 = require("./middleware/auth");
const istTime_1 = require("./utils/istTime");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/dashboard', dashboard_routes_1.default);
app.use('/api/v1/reports', report_routes_1.default);
app.use('/api/v1/audit-logs', audit_routes_1.default);
app.use('/api/v1/kpi', kpi_routes_1.default);
app.use('/api/v1/assets', asset_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 7 & PHASE 4: DASHBOARDS, REPORTS, AUDIT & KPI SUITE ===');
    const todayIst = (0, istTime_1.getIstDateString)();
    const directorUser = {
        id: 'u-dir',
        email: 'director@enterprenexsolution.com',
        role: 'Super Admin',
        name: 'Managing Director',
        employeeId: '202600000001',
        department: 'Executive Board',
        status: 'Active',
        password: 'hash-dir',
        mustChangePassword: false
    };
    const emp1User = {
        id: 'u-emp1',
        email: 'emp1@enterprenexsolution.com',
        role: 'Developer',
        name: 'Alice Dev',
        employeeId: '202600000011',
        department: 'Engineering',
        status: 'Active',
        password: 'hash-emp1',
        mustChangePassword: false
    };
    const employeesDb = [
        {
            id: 'e-1',
            employeeId: '202600000011',
            name: 'Alice Dev',
            department: 'Engineering',
            role: 'Developer',
            joinDate: todayIst,
            approvalStatus: 'Approved',
            status: 'Active',
            workloadPercentage: 80,
            performanceRating: 4.5,
            createdAt: new Date()
        },
        {
            id: 'e-2',
            employeeId: '202600000012',
            name: 'Bob Trainee',
            department: 'IT',
            role: 'Intern',
            joinDate: todayIst,
            approvalStatus: 'Pending Director Approval',
            status: 'Active',
            workloadPercentage: 50,
            performanceRating: 4.0,
            createdAt: new Date()
        }
    ];
    const tasksDb = [
        {
            id: 't-1',
            title: 'Fix OAuth',
            status: 'In Progress',
            assignedTo: 'Alice Dev',
            department: 'Engineering',
            projectName: 'Core',
            dueDate: '2026-12-31',
            loggedHours: 4.5,
            estimatedHours: 8
        },
        {
            id: 't-2',
            title: 'Deploy DB',
            status: 'Done', // Legacy alias -> Completed
            assignedTo: 'Bob Trainee',
            department: 'IT',
            projectName: 'Core',
            dueDate: '2026-10-01',
            loggedHours: 6.0,
            estimatedHours: 6
        }
    ];
    const invoicesDb = [
        { id: 'inv-1', status: 'Partially Paid', totalAmount: 118000, amount: 118000, paidAmount: 50000, taxAmount: 18000 }
    ];
    const expensesDb = [{ id: 'exp-1', amount: 12000 }];
    const kpiDb = [];
    const okrDb = [];
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, emp1User];
        return all.find(u => u.id === where?.id || u.email === where?.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({
        status: 'Active',
        approvalStatus: 'Approved',
        department: 'Engineering'
    });
    db_1.prisma.employee.count = async (args = {}) => {
        const where = args?.where;
        if (where?.status === 'Active')
            return employeesDb.filter(e => e.status === 'Active').length;
        if (where?.approvalStatus)
            return employeesDb.filter(e => e.approvalStatus === 'Pending Director Approval').length;
        return employeesDb.length;
    };
    db_1.prisma.employee.findMany = async (args = {}) => {
        const where = args?.where;
        if (where?.OR) {
            return employeesDb.filter(e => where.OR.some((c) => e.id === c.id || e.employeeId === c.employeeId));
        }
        return employeesDb;
    };
    db_1.prisma.offerLetter.count = async () => 1;
    db_1.prisma.offerLetter.findMany = async () => [{ id: 'o-1', status: 'Approved', department: 'IT', ctcAnnual: 600000, createdAt: new Date() }];
    db_1.prisma.project.count = async () => 2;
    db_1.prisma.task.findMany = async (args = {}) => {
        const where = args?.where;
        if (where?.assignedTo)
            return tasksDb.filter(t => t.assignedTo === where.assignedTo);
        return tasksDb;
    };
    db_1.prisma.attendanceRecord.findMany = async () => [{ status: 'Present', isLate: false }];
    db_1.prisma.attendanceRecord.findFirst = async () => ({ status: 'Present', date: todayIst });
    db_1.prisma.leaveRequest.count = async () => 1;
    db_1.prisma.leaveRequest.findMany = async () => [];
    db_1.prisma.leaveBalance.findFirst = async () => null;
    db_1.prisma.expense.count = async () => 0;
    db_1.prisma.expense.findMany = async () => expensesDb;
    db_1.prisma.invoice.findMany = async () => invoicesDb;
    db_1.prisma.taskTimeSession.findMany = async () => [{ verifiedActiveMinutes: 150 }];
    const assetsTicketsDb = [];
    db_1.prisma.supportTicket.count = async () => 2;
    db_1.prisma.supportTicket.create = async ({ data }) => {
        const row = { id: `tkt-${assetsTicketsDb.length + 1}`, createdAt: new Date(), ...data };
        assetsTicketsDb.push(row);
        return row;
    };
    db_1.prisma.ewmsNotification.create = async ({ data }) => ({ id: 'notif-1', ...data });
    db_1.prisma.auditLog.create = async () => ({ id: 'log-1' });
    db_1.prisma.companyAnnouncement.findMany = async () => [];
    db_1.prisma.scheduledMeeting.findMany = async () => [];
    db_1.prisma.asset.findMany = async () => [];
    db_1.prisma.auditLog.findMany = async () => [
        { id: 'log-1', action: 'USER_LOGIN', category: 'Security', details: 'Signed in', actor: 'Managing Director', timestamp: new Date() }
    ];
    db_1.prisma.kpiScorecard.create = async ({ data }) => {
        const row = { id: `kpi-${kpiDb.length + 1}`, ...data };
        kpiDb.push(row);
        return row;
    };
    db_1.prisma.objectiveKeyResult.create = async ({ data }) => {
        const row = { id: `okr-${okrDb.length + 1}`, ...data };
        okrDb.push(row);
        return row;
    };
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const tokenDir = (0, auth_1.signAuthToken)(directorUser);
    const tokenEmp = (0, auth_1.signAuthToken)(emp1User);
    try {
        await runCase('Employees cannot access /dashboard/executive, /reports/workforce-summary, or /audit-logs (403)', async () => {
            strict_1.default.equal((await fetch(`${baseUrl}/api/v1/dashboard/executive`, { headers: { 'x-forwarded-for': '127.0.0.1' } })).status, 401);
            strict_1.default.equal((await fetch(`${baseUrl}/api/v1/dashboard/executive`, {
                headers: { Authorization: `Bearer ${tokenEmp}`, 'x-forwarded-for': '127.0.0.1' }
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/api/v1/reports/workforce-summary`, {
                headers: { Authorization: `Bearer ${tokenEmp}`, 'x-forwarded-for': '127.0.0.1' }
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/api/v1/audit-logs`, {
                headers: { Authorization: `Bearer ${tokenEmp}` }
            })).status, 403);
        });
        await runCase('Executive dashboard & workforce summary totals match database records and IST date', async () => {
            const rExec = await fetch(`${baseUrl}/api/v1/dashboard/executive`, {
                headers: { Authorization: `Bearer ${tokenDir}`, 'x-forwarded-for': '127.0.0.1' }
            });
            strict_1.default.equal(rExec.status, 200);
            const execData = await rExec.json();
            strict_1.default.equal(execData.summary.dateIst, todayIst);
            strict_1.default.equal(execData.summary.totalEmployees, 2);
            strict_1.default.equal(execData.summary.activeTasks, 1); // Only 'In Progress'; 'Done' normalized to 'Completed'
            strict_1.default.equal(execData.summary.totalLoggedHours, 10.5);
            strict_1.default.equal(execData.summary.collectedRevenue, 50000);
            strict_1.default.equal(execData.summary.outstandingReceivables, 68000);
            strict_1.default.equal(execData.summary.totalExpensesAmount, 12000);
            const rRep = await fetch(`${baseUrl}/api/v1/reports/workforce-summary`, {
                headers: { Authorization: `Bearer ${tokenDir}`, 'x-forwarded-for': '127.0.0.1' }
            });
            if (rRep.status !== 200) {
                throw new Error(`workforce-summary failed (${rRep.status}): ${await rRep.text()}`);
            }
            strict_1.default.equal(rRep.status, 200);
            const repData = await rRep.json();
            strict_1.default.equal(repData.summary.dateIst, todayIst);
            strict_1.default.equal(repData.summary.completedTasks, 1);
            strict_1.default.equal(repData.summary.inProgressTasks, 1);
            strict_1.default.equal(repData.summary.totalVerifiedHours, 2.5); // 150 mins / 60
            strict_1.default.equal(repData.summary.collectedRevenue, 50000);
        });
        await runCase('Employee performance enforces ownership & audit logs + KPI/OKR creation persist', async () => {
            const rPerf = await fetch(`${baseUrl}/api/v1/reports/employee-performance`, {
                headers: { Authorization: `Bearer ${tokenEmp}` }
            });
            strict_1.default.equal(rPerf.status, 200);
            const perfData = await rPerf.json();
            strict_1.default.equal(perfData.performance.length, 1);
            strict_1.default.equal(perfData.performance[0].employee.employeeId, emp1User.employeeId);
            const rAudit = await fetch(`${baseUrl}/api/v1/audit-logs`, {
                headers: { Authorization: `Bearer ${tokenDir}` }
            });
            strict_1.default.equal(rAudit.status, 200);
            const auditData = await rAudit.json();
            strict_1.default.equal(auditData.logs.length, 1);
            const rKpi = await fetch(`${baseUrl}/api/v1/kpi`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ employeeId: '202600000011', employeeName: 'Alice Dev', overallScore: 92 })
            });
            strict_1.default.equal(rKpi.status, 201);
            const rOkr = await fetch(`${baseUrl}/api/v1/kpi/okrs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ title: 'Q4 Zero Bugs', keyResults: [{ id: 'kr-1', progressPercent: 60 }] })
            });
            strict_1.default.equal(rOkr.status, 201);
            const rAssetReq = await fetch(`${baseUrl}/api/v1/assets/request`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEmp}` },
                body: JSON.stringify({ category: 'Monitor', reason: 'Dual display for PR review', urgency: 'High' })
            });
            strict_1.default.equal(rAssetReq.status, 201);
            const assetReqData = await rAssetReq.json();
            strict_1.default.equal(assetReqData.ticket.category, 'IT Hardware Request');
            strict_1.default.equal(assetsTicketsDb.length, 1);
        });
        console.log(`\nALL ${passed}/3 MODULE 7 & PHASE 4 TESTS PASSED`);
    }
    finally {
        server.close();
    }
}
runTests().catch(err => {
    console.error('Module 7 test suite failed:', err);
    process.exit(1);
});
