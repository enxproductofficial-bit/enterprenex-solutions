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
    console.log('=== PHASE 3 MODULE 4: TIMER & TIMESHEETS VERIFICATION SUITE ===');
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
    const emp2User = {
        id: 'u-emp2',
        email: 'emp2@enterprenexsolution.com',
        role: 'Developer',
        name: 'Bob QA',
        employeeId: '202600000012',
        department: 'Quality Assurance',
        status: 'Active',
        password: 'hash-emp2',
        mustChangePassword: false
    };
    const tasksDb = [
        {
            id: 'task-timer-1',
            title: 'Implement OAuth Flow',
            description: 'Auth integration',
            projectId: 'prj-1',
            projectName: 'Core Platform',
            assignedTo: 'Alice Dev',
            department: 'Engineering',
            assignedBy: 'Managing Director',
            assignedByRole: 'Director',
            reviewer: 'Managing Director',
            priority: 'High',
            status: 'In Progress',
            startDate: '2026-10-01',
            dueDate: '2026-10-30',
            estimatedHours: 8,
            loggedHours: 0,
            tagsJson: '["Auth"]',
            attachmentsJson: '[]',
            supportingDocumentsJson: '[]',
            subtasksJson: '[]',
            completionRemarks: null,
            reviewNotes: null,
            createdAt: new Date()
        }
    ];
    const sessionsDb = [
        {
            id: 'sess-existing-other',
            taskId: 'task-timer-99',
            employeeName: 'Bob QA',
            employeeRole: 'Developer',
            startedAt: new Date(Date.now() - 30 * 60000),
            endedAt: new Date(),
            lastHeartbeatAt: new Date(),
            durationMinutes: 30,
            durationSeconds: 1800,
            verifiedActiveMinutes: 30,
            idleMinutes: 0,
            idleSeconds: 0,
            heartbeatCount: 30,
            isTamperFlagged: false,
            isVerified: true,
            status: 'Completed',
            activityNote: 'QA review',
            task: {
                id: 'task-timer-99',
                title: 'QA Smoke',
                projectName: 'Core Platform',
                assignedTo: 'Bob QA',
                department: 'Quality Assurance',
                status: 'In Progress',
                loggedHours: 0.5
            }
        }
    ];
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, emp1User, emp2User];
        return all.find(u => u.id === where?.id || u.email === where?.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({
        status: 'Active',
        approvalStatus: 'Approved',
        department: 'Engineering'
    });
    db_1.prisma.task.findMany = async ({ where }) => {
        if (Array.isArray(where?.id?.in)) {
            return tasksDb.filter(t => where.id.in.includes(t.id));
        }
        return tasksDb;
    };
    db_1.prisma.task.findUnique = async ({ where }) => tasksDb.find(t => t.id === where?.id) || null;
    db_1.prisma.task.update = async ({ where, data }) => {
        const idx = tasksDb.findIndex(t => t.id === where.id);
        if (idx === -1)
            return null;
        tasksDb[idx] = { ...tasksDb[idx], ...data };
        return tasksDb[idx];
    };
    db_1.prisma.taskTimeSession.findFirst = async ({ where }) => {
        return (sessionsDb.find(s => (!where?.taskId || s.taskId === where.taskId) &&
            (!where?.employeeName || s.employeeName === where.employeeName) &&
            (where?.endedAt === null ? s.endedAt === null : true)) || null);
    };
    db_1.prisma.taskTimeSession.findUnique = async ({ where }) => sessionsDb.find(s => s.id === where?.id) || null;
    db_1.prisma.taskTimeSession.findMany = async ({ where }) => {
        return sessionsDb.filter(s => {
            if (where?.taskId && s.taskId !== where.taskId)
                return false;
            if (where?.employeeName?.contains) {
                return s.employeeName.toLowerCase().includes(where.employeeName.contains.toLowerCase());
            }
            if (Array.isArray(where?.OR)) {
                return where.OR.some((clause) => {
                    if (clause?.employeeName?.contains) {
                        return s.employeeName.toLowerCase().includes(clause.employeeName.contains.toLowerCase());
                    }
                    return false;
                });
            }
            return true;
        });
    };
    db_1.prisma.taskTimeSession.create = async ({ data }) => {
        const rec = {
            id: `sess-${sessionsDb.length + 1}`,
            endedAt: null,
            ...data,
            task: {
                id: tasksDb[0].id,
                title: tasksDb[0].title,
                projectName: tasksDb[0].projectName,
                assignedTo: tasksDb[0].assignedTo,
                department: tasksDb[0].department,
                status: tasksDb[0].status,
                loggedHours: tasksDb[0].loggedHours
            }
        };
        sessionsDb.push(rec);
        return rec;
    };
    db_1.prisma.taskTimeSession.update = async ({ where, data }) => {
        const idx = sessionsDb.findIndex(s => s.id === where.id);
        if (idx === -1)
            return null;
        sessionsDb[idx] = { ...sessionsDb[idx], ...data };
        return sessionsDb[idx];
    };
    db_1.prisma.$transaction = async (fn) => fn(db_1.prisma);
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const tokenDir = (0, auth_1.signAuthToken)(directorUser);
    const tokenEmp1 = (0, auth_1.signAuthToken)(emp1User);
    const tokenEmp2 = (0, auth_1.signAuthToken)(emp2User);
    try {
        await runCase('Unauthorized (no token) and cross-employee stopwatch/timesheet access rejected', async () => {
            const rNoAuth = await fetch(`${baseUrl}/api/v1/tasks/timesheets`);
            strict_1.default.equal(rNoAuth.status, 401);
            const rOtherStart = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${tokenEmp2}` }
            });
            strict_1.default.equal(rOtherStart.status, 403);
        });
        let activeSessionId = '';
        await runCase('Start creates single session and duplicate start reuses open session', async () => {
            const rStart1 = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${tokenEmp1}` }
            });
            strict_1.default.equal(rStart1.status, 201);
            const body1 = await rStart1.json();
            strict_1.default.ok(body1.sessionId);
            activeSessionId = body1.sessionId;
            const rStart2 = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${tokenEmp1}` }
            });
            strict_1.default.equal(rStart2.status, 200);
            const body2 = await rStart2.json();
            strict_1.default.equal(body2.sessionId, activeSessionId);
            strict_1.default.equal(body2.resumed, true);
        });
        await runCase('Rapid replay heartbeat (<10s server delta) is blocked', async () => {
            const rBurst = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/heartbeat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${tokenEmp1}`
                },
                body: JSON.stringify({ sessionId: activeSessionId, isTabActive: true, userActiveRecent: true })
            });
            strict_1.default.equal(rBurst.status, 400);
            const body = await rBurst.json();
            strict_1.default.equal(body.tamperBlocked, true);
        });
        await runCase('Working in IDE/another tab (isTabActive=false, isIdle=false) counts as active, not idle', async () => {
            const session = sessionsDb.find(s => s.id === activeSessionId);
            // Simulate 120s elapsed wall clock with 1 active beat followed by 1 external-IDE beat
            session.startedAt = new Date(Date.now() - 2 * 60000);
            session.lastHeartbeatAt = new Date(Date.now() - 60000);
            const rIdeBeat = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/heartbeat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${tokenEmp1}`
                },
                body: JSON.stringify({
                    sessionId: activeSessionId,
                    isTabActive: false,
                    userActiveRecent: true,
                    isIdle: false
                })
            });
            strict_1.default.equal(rIdeBeat.status, 200);
            const body = await rIdeBeat.json();
            strict_1.default.equal(body.activelyWorking, true);
            strict_1.default.equal(body.verifiedActiveMinutes, 1);
            strict_1.default.equal(body.idleMinutes, 0);
            strict_1.default.equal(body.isTamperFlagged, false);
        });
        await runCase('120s in-tab idle marks idleMinutes and stop only commits verified active time', async () => {
            const session = sessionsDb.find(s => s.id === activeSessionId);
            session.startedAt = new Date(Date.now() - 4 * 60000);
            session.lastHeartbeatAt = new Date(Date.now() - 120000);
            const rIdleBeat = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/heartbeat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${tokenEmp1}`
                },
                body: JSON.stringify({
                    sessionId: activeSessionId,
                    isTabActive: true,
                    userActiveRecent: false,
                    isIdle: true
                })
            });
            strict_1.default.equal(rIdleBeat.status, 200);
            const beatBody = await rIdleBeat.json();
            strict_1.default.equal(beatBody.activelyWorking, false);
            strict_1.default.equal(beatBody.verifiedActiveMinutes, 1);
            strict_1.default.equal(beatBody.idleMinutes, 2);
            const rStop = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/stop`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${tokenEmp1}`
                },
                body: JSON.stringify({ sessionId: activeSessionId, activityNote: 'Finished IDE + EWMS work' })
            });
            strict_1.default.equal(rStop.status, 200);
            const stopBody = await rStop.json();
            strict_1.default.equal(stopBody.verifiedActiveMinutes, 1);
            strict_1.default.equal(stopBody.totalWallMinutes, 4);
            strict_1.default.equal(stopBody.hoursAdded, 0.02);
            // Re-stopping an already stopped session returns 400
            const rDoubleStop = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/stop`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${tokenEmp1}`
                },
                body: JSON.stringify({ sessionId: activeSessionId })
            });
            strict_1.default.equal(rDoubleStop.status, 400);
        });
        await runCase('Timesheets endpoint enforces role scoping (employee own vs director all)', async () => {
            const rEmp = await fetch(`${baseUrl}/api/v1/tasks/timesheets`, {
                headers: { Authorization: `Bearer ${tokenEmp1}` }
            });
            strict_1.default.equal(rEmp.status, 200);
            const empData = await rEmp.json();
            strict_1.default.equal(empData.sessions.length, 1);
            strict_1.default.equal(empData.sessions[0].employeeName, 'Alice Dev');
            const rDir = await fetch(`${baseUrl}/api/v1/tasks/timesheets`, {
                headers: { Authorization: `Bearer ${tokenDir}` }
            });
            strict_1.default.equal(rDir.status, 200);
            const dirData = await rDir.json();
            strict_1.default.equal(dirData.sessions.length, 2);
            strict_1.default.equal(dirData.summary.totalSessions, 2);
        });
        console.log(`\nALL ${passed}/6 MODULE 4 TIMER & TIMESHEETS TESTS PASSED`);
    }
    finally {
        server.close();
    }
}
runTests().catch(err => {
    console.error('Module 4 test suite failed:', err);
    process.exit(1);
});
