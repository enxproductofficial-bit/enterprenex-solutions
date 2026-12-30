import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import taskRoutes from './routes/task.routes';
import { signAuthToken } from './middleware/auth';

const app = express();
app.use(express.json());
app.use('/api/v1/tasks', taskRoutes);

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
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

  const tasksDb: any[] = [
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

  const sessionsDb: any[] = [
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

  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, emp1User, emp2User];
    return all.find(u => u.id === where?.id || u.email === where?.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({
    status: 'Active',
    approvalStatus: 'Approved',
    department: 'Engineering'
  });

  (prisma.task as any).findMany = async ({ where }: any) => {
    if (Array.isArray(where?.id?.in)) {
      return tasksDb.filter(t => where.id.in.includes(t.id));
    }
    return tasksDb;
  };
  (prisma.task as any).findUnique = async ({ where }: any) => tasksDb.find(t => t.id === where?.id) || null;
  (prisma.task as any).update = async ({ where, data }: any) => {
    const idx = tasksDb.findIndex(t => t.id === where.id);
    if (idx === -1) return null;
    tasksDb[idx] = { ...tasksDb[idx], ...data };
    return tasksDb[idx];
  };

  (prisma.taskTimeSession as any).findFirst = async ({ where }: any) => {
    return (
      sessionsDb.find(
        s =>
          (!where?.taskId || s.taskId === where.taskId) &&
          (!where?.employeeName || s.employeeName === where.employeeName) &&
          (where?.endedAt === null ? s.endedAt === null : true)
      ) || null
    );
  };
  (prisma.taskTimeSession as any).findUnique = async ({ where }: any) =>
    sessionsDb.find(s => s.id === where?.id) || null;
  (prisma.taskTimeSession as any).findMany = async ({ where }: any) => {
    return sessionsDb.filter(s => {
      if (where?.taskId && s.taskId !== where.taskId) return false;
      if (where?.employeeName?.contains) {
        return s.employeeName.toLowerCase().includes(where.employeeName.contains.toLowerCase());
      }
      if (Array.isArray(where?.OR)) {
        return where.OR.some((clause: any) => {
          if (clause?.employeeName?.contains) {
            return s.employeeName.toLowerCase().includes(clause.employeeName.contains.toLowerCase());
          }
          return false;
        });
      }
      return true;
    });
  };
  (prisma.taskTimeSession as any).create = async ({ data }: any) => {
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
  (prisma.taskTimeSession as any).update = async ({ where, data }: any) => {
    const idx = sessionsDb.findIndex(s => s.id === where.id);
    if (idx === -1) return null;
    sessionsDb[idx] = { ...sessionsDb[idx], ...data };
    return sessionsDb[idx];
  };

  (prisma as any).$transaction = async (fn: any) => fn(prisma);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const addr: any = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const tokenDir = signAuthToken(directorUser);
  const tokenEmp1 = signAuthToken(emp1User);
  const tokenEmp2 = signAuthToken(emp2User);

  try {
    await runCase('Unauthorized (no token) and cross-employee stopwatch/timesheet access rejected', async () => {
      const rNoAuth = await fetch(`${baseUrl}/api/v1/tasks/timesheets`);
      assert.equal(rNoAuth.status, 401);

      const rOtherStart = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenEmp2}` }
      });
      assert.equal(rOtherStart.status, 403);
    });

    let activeSessionId = '';
    await runCase('Start creates single session and duplicate start reuses open session', async () => {
      const rStart1 = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenEmp1}` }
      });
      assert.equal(rStart1.status, 201);
      const body1: any = await rStart1.json();
      assert.ok(body1.sessionId);
      activeSessionId = body1.sessionId;

      const rStart2 = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/start`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenEmp1}` }
      });
      assert.equal(rStart2.status, 200);
      const body2: any = await rStart2.json();
      assert.equal(body2.sessionId, activeSessionId);
      assert.equal(body2.resumed, true);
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
      assert.equal(rBurst.status, 400);
      const body: any = await rBurst.json();
      assert.equal(body.tamperBlocked, true);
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
      assert.equal(rIdeBeat.status, 200);
      const body: any = await rIdeBeat.json();
      assert.equal(body.activelyWorking, true);
      assert.equal(body.verifiedActiveMinutes, 1);
      assert.equal(body.idleMinutes, 0);
      assert.equal(body.isTamperFlagged, false);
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
      assert.equal(rIdleBeat.status, 200);
      const beatBody: any = await rIdleBeat.json();
      assert.equal(beatBody.activelyWorking, false);
      assert.equal(beatBody.verifiedActiveMinutes, 1);
      assert.equal(beatBody.idleMinutes, 2);

      const rStop = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/stop`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEmp1}`
        },
        body: JSON.stringify({ sessionId: activeSessionId, activityNote: 'Finished IDE + EWMS work' })
      });
      assert.equal(rStop.status, 200);
      const stopBody: any = await rStop.json();
      assert.equal(stopBody.verifiedActiveMinutes, 1);
      assert.equal(stopBody.totalWallMinutes, 4);
      assert.equal(stopBody.hoursAdded, 0.02);

      // Re-stopping an already stopped session returns 400
      const rDoubleStop = await fetch(`${baseUrl}/api/v1/tasks/task-timer-1/stopwatch/stop`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEmp1}`
        },
        body: JSON.stringify({ sessionId: activeSessionId })
      });
      assert.equal(rDoubleStop.status, 400);
    });

    await runCase('Timesheets endpoint enforces role scoping (employee own vs director all)', async () => {
      const rEmp = await fetch(`${baseUrl}/api/v1/tasks/timesheets`, {
        headers: { Authorization: `Bearer ${tokenEmp1}` }
      });
      assert.equal(rEmp.status, 200);
      const empData: any = await rEmp.json();
      assert.equal(empData.sessions.length, 1);
      assert.equal(empData.sessions[0].employeeName, 'Alice Dev');

      const rDir = await fetch(`${baseUrl}/api/v1/tasks/timesheets`, {
        headers: { Authorization: `Bearer ${tokenDir}` }
      });
      assert.equal(rDir.status, 200);
      const dirData: any = await rDir.json();
      assert.equal(dirData.sessions.length, 2);
      assert.equal(dirData.summary.totalSessions, 2);
    });

    console.log(`\nALL ${passed}/6 MODULE 4 TIMER & TIMESHEETS TESTS PASSED`);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('Module 4 test suite failed:', err);
  process.exit(1);
});
