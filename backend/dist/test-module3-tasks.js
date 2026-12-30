"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const task_routes_1 = __importDefault(require("./routes/task.routes"));
const auth_1 = require("./middleware/auth");
const taskStatus_1 = require("./utils/taskStatus");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/tasks', task_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 3: TASKS & KANBAN VERIFICATION SUITE ===');
    await runCase('Canonical 9-stage statuses normalize legacy status names accurately', () => {
        strict_1.default.equal(taskStatus_1.CANONICAL_TASK_STATUSES.length, 9);
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('Assigned'), 'To Do');
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('Under Review'), 'In Review');
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('Changes Required'), 'Revision Required');
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('Rejected'), 'Revision Required');
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('On Hold'), 'Blocked');
        strict_1.default.equal((0, taskStatus_1.normalizeTaskStatus)('Done'), 'Completed');
        strict_1.default.equal((0, taskStatus_1.isValidTaskStatusInput)('Invalid Status XYZ'), false);
    });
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
        employeeId: 'ZCX-EMP-0201',
        department: 'Engineering',
        status: 'Active',
        password: 'hash-emp1',
        mustChangePassword: false
    };
    const emp2User = {
        id: 'u-emp2',
        email: 'emp2@enterprenexsolution.com',
        role: 'Developer',
        name: 'Bob Dev',
        employeeId: 'ZCX-EMP-0202',
        department: 'Engineering',
        status: 'Active',
        password: 'hash-emp2',
        mustChangePassword: false
    };
    const taskRows = [
        {
            id: 'tsk-1',
            title: 'Alice Task',
            description: 'Auth API',
            assignedTo: 'Alice Dev',
            dueDate: '2026-12-31',
            status: 'Assigned',
            priority: 'High',
            loggedHours: 0,
            estimatedHours: 8,
            subtasksJson: '[]',
            tagsJson: '[]',
            attachmentsJson: '[]',
            supportingDocumentsJson: '[]'
        },
        {
            id: 'tsk-2',
            title: 'Bob Secret Task',
            description: 'Private client module',
            assignedTo: 'Bob Dev',
            dueDate: '2026-12-31',
            status: 'In Progress',
            priority: 'Medium',
            loggedHours: 0,
            estimatedHours: 6,
            subtasksJson: '[]',
            tagsJson: '[]',
            attachmentsJson: '[]',
            supportingDocumentsJson: '[]'
        }
    ];
    const commentRows = [];
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, emp1User, emp2User];
        return all.find(u => u.id === where.id || u.email === where.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({ status: 'Active', approvalStatus: 'Approved', department: 'Engineering' });
    db_1.prisma.ewmsNotification.create = async ({ data }) => ({ id: 'notif-1', ...data });
    db_1.prisma.auditLog.create = async () => ({ id: 'log-1' });
    db_1.prisma.taskComment.create = async ({ data }) => {
        const c = { id: `cmt-${commentRows.length + 1}`, createdAt: new Date(), ...data };
        commentRows.push(c);
        return c;
    };
    db_1.prisma.taskComment.findMany = async ({ where }) => {
        if (Array.isArray(where?.taskId?.in)) {
            return commentRows.filter(c => where.taskId.in.includes(c.taskId));
        }
        return commentRows;
    };
    db_1.prisma.task.findMany = async ({ where }) => {
        if (!where || !where.OR)
            return taskRows;
        return taskRows.filter(t => where.OR.some((c) => c.assignedTo?.contains && t.assignedTo.toLowerCase().includes(c.assignedTo.contains.toLowerCase())));
    };
    db_1.prisma.task.findUnique = async ({ where }) => taskRows.find(t => t.id === where.id) || null;
    db_1.prisma.task.create = async ({ data }) => {
        const row = { id: `tsk-${taskRows.length + 1}`, loggedHours: 0, ...data };
        taskRows.push(row);
        return row;
    };
    db_1.prisma.task.update = async ({ where, data }) => {
        const idx = taskRows.findIndex(t => t.id === where.id);
        taskRows[idx] = { ...taskRows[idx], ...data };
        return taskRows[idx];
    };
    db_1.prisma.task.delete = async ({ where }) => {
        const idx = taskRows.findIndex(t => t.id === where.id);
        return taskRows.splice(idx, 1)[0];
    };
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/tasks`;
    const dirToken = (0, auth_1.signAuthToken)(directorUser);
    const emp1Token = (0, auth_1.signAuthToken)(emp1User);
    try {
        await runCase('Unauthenticated requests return 401', async () => {
            strict_1.default.equal((await fetch(baseUrl)).status, 401);
        });
        await runCase('Employee GET /tasks returns only assigned tasks (normalized) & hides others', async () => {
            const res = await fetch(baseUrl, { headers: { Authorization: `Bearer ${emp1Token}` } });
            strict_1.default.equal(res.status, 200);
            const data = await res.json();
            strict_1.default.equal(data.tasks.length, 1);
            strict_1.default.equal(data.tasks[0].id, 'tsk-1');
            strict_1.default.equal(data.tasks[0].status, 'To Do');
        });
        await runCase('Unauthorized employee receives 403 on create, delete, review, marking Completed, or modifying Bob task', async () => {
            strict_1.default.equal((await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ title: 'X', assignedTo: 'Bob Dev', dueDate: '2026-12-31' })
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/tsk-2/submit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ completionRemarks: 'Hijack' })
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/tsk-1`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ status: 'Completed' })
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/tsk-1/director-review`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ action: 'Approve' })
            })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/tsk-1`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${emp1Token}` }
            })).status, 403);
        });
        await runCase('Invalid status is rejected with 400 and Kanban lifecycle submit -> revision -> complete works', async () => {
            const badStatus = await fetch(`${baseUrl}/tsk-1`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ status: 'BogusStatus' })
            });
            strict_1.default.equal(badStatus.status, 400);
            const submitRes = await fetch(`${baseUrl}/tsk-1/submit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
                body: JSON.stringify({ completionRemarks: 'PR ready' })
            });
            strict_1.default.equal(submitRes.status, 200);
            strict_1.default.equal((await submitRes.json()).task.status, 'In Review');
            const rejectRes = await fetch(`${baseUrl}/tsk-1/director-review`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
                body: JSON.stringify({ action: 'Reject', remarks: 'Add unit tests' })
            });
            strict_1.default.equal(rejectRes.status, 200);
            strict_1.default.equal((await rejectRes.json()).task.status, 'Revision Required');
            const approveRes = await fetch(`${baseUrl}/tsk-1/director-review`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
                body: JSON.stringify({ action: 'Approve', remarks: 'Verified' })
            });
            strict_1.default.equal(approveRes.status, 200);
            strict_1.default.equal((await approveRes.json()).task.status, 'Completed');
            // Verify persisted comments hydrate on GET /tasks
            const afterFetch = await fetch(baseUrl, { headers: { Authorization: `Bearer ${emp1Token}` } });
            strict_1.default.equal(afterFetch.status, 200);
            const afterData = await afterFetch.json();
            strict_1.default.ok(afterData.tasks[0].comments.length >= 1);
        });
    }
    finally {
        await new Promise(resolve => server.close(() => resolve()));
    }
    console.log(`\nALL ${passed}/${passed} MODULE 3 TASKS & KANBAN TESTS PASSED`);
}
runTests().catch((err) => {
    console.error('Module 3 test failed:', err);
    process.exit(1);
});
