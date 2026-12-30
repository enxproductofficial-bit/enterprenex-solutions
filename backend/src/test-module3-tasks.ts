import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import taskRoutes from './routes/task.routes';
import { signAuthToken } from './middleware/auth';
import { CANONICAL_TASK_STATUSES, isValidTaskStatusInput, normalizeTaskStatus } from './utils/taskStatus';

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

  console.log('=== PHASE 3 MODULE 3: TASKS & KANBAN VERIFICATION SUITE ===');

  await runCase('Canonical 9-stage statuses normalize legacy status names accurately', () => {
    assert.equal(CANONICAL_TASK_STATUSES.length, 9);
    assert.equal(normalizeTaskStatus('Assigned'), 'To Do');
    assert.equal(normalizeTaskStatus('Under Review'), 'In Review');
    assert.equal(normalizeTaskStatus('Changes Required'), 'Revision Required');
    assert.equal(normalizeTaskStatus('Rejected'), 'Revision Required');
    assert.equal(normalizeTaskStatus('On Hold'), 'Blocked');
    assert.equal(normalizeTaskStatus('Done'), 'Completed');
    assert.equal(isValidTaskStatusInput('Invalid Status XYZ'), false);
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

  const taskRows: any[] = [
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

  const commentRows: any[] = [];
  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, emp1User, emp2User];
    return all.find(u => u.id === where.id || u.email === where.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({ status: 'Active', approvalStatus: 'Approved', department: 'Engineering' });
  (prisma.ewmsNotification as any).create = async ({ data }: any) => ({ id: 'notif-1', ...data });
  (prisma.auditLog as any).create = async () => ({ id: 'log-1' });
  (prisma.taskComment as any).create = async ({ data }: any) => {
    const c = { id: `cmt-${commentRows.length + 1}`, createdAt: new Date(), ...data };
    commentRows.push(c);
    return c;
  };
  (prisma.taskComment as any).findMany = async ({ where }: any) => {
    if (Array.isArray(where?.taskId?.in)) {
      return commentRows.filter(c => where.taskId.in.includes(c.taskId));
    }
    return commentRows;
  };

  (prisma.task as any).findMany = async ({ where }: any) => {
    if (!where || !where.OR) return taskRows;
    return taskRows.filter(t =>
      where.OR.some((c: any) =>
        c.assignedTo?.contains && t.assignedTo.toLowerCase().includes(c.assignedTo.contains.toLowerCase())
      )
    );
  };
  (prisma.task as any).findUnique = async ({ where }: any) => taskRows.find(t => t.id === where.id) || null;
  (prisma.task as any).create = async ({ data }: any) => {
    const row = { id: `tsk-${taskRows.length + 1}`, loggedHours: 0, ...data };
    taskRows.push(row);
    return row;
  };
  (prisma.task as any).update = async ({ where, data }: any) => {
    const idx = taskRows.findIndex(t => t.id === where.id);
    taskRows[idx] = { ...taskRows[idx], ...data };
    return taskRows[idx];
  };
  (prisma.task as any).delete = async ({ where }: any) => {
    const idx = taskRows.findIndex(t => t.id === where.id);
    return taskRows.splice(idx, 1)[0];
  };

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/tasks`;

  const dirToken = signAuthToken(directorUser);
  const emp1Token = signAuthToken(emp1User);

  try {
    await runCase('Unauthenticated requests return 401', async () => {
      assert.equal((await fetch(baseUrl)).status, 401);
    });

    await runCase('Employee GET /tasks returns only assigned tasks (normalized) & hides others', async () => {
      const res = await fetch(baseUrl, { headers: { Authorization: `Bearer ${emp1Token}` } });
      assert.equal(res.status, 200);
      const data: any = await res.json();
      assert.equal(data.tasks.length, 1);
      assert.equal(data.tasks[0].id, 'tsk-1');
      assert.equal(data.tasks[0].status, 'To Do');
    });

    await runCase('Unauthorized employee receives 403 on create, delete, review, marking Completed, or modifying Bob task', async () => {
      assert.equal(
        (await fetch(baseUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ title: 'X', assignedTo: 'Bob Dev', dueDate: '2026-12-31' })
        })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseUrl}/tsk-2/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ completionRemarks: 'Hijack' })
        })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseUrl}/tsk-1`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ status: 'Completed' })
        })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseUrl}/tsk-1/director-review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
          body: JSON.stringify({ action: 'Approve' })
        })).status,
        403
      );
      assert.equal(
        (await fetch(`${baseUrl}/tsk-1`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${emp1Token}` }
        })).status,
        403
      );
    });

    await runCase('Invalid status is rejected with 400 and Kanban lifecycle submit -> revision -> complete works', async () => {
      const badStatus = await fetch(`${baseUrl}/tsk-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
        body: JSON.stringify({ status: 'BogusStatus' })
      });
      assert.equal(badStatus.status, 400);

      const submitRes = await fetch(`${baseUrl}/tsk-1/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1Token}` },
        body: JSON.stringify({ completionRemarks: 'PR ready' })
      });
      assert.equal(submitRes.status, 200);
      assert.equal(((await submitRes.json()) as any).task.status, 'In Review');

      const rejectRes = await fetch(`${baseUrl}/tsk-1/director-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
        body: JSON.stringify({ action: 'Reject', remarks: 'Add unit tests' })
      });
      assert.equal(rejectRes.status, 200);
      assert.equal(((await rejectRes.json()) as any).task.status, 'Revision Required');

      const approveRes = await fetch(`${baseUrl}/tsk-1/director-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
        body: JSON.stringify({ action: 'Approve', remarks: 'Verified' })
      });
      assert.equal(approveRes.status, 200);
      assert.equal(((await approveRes.json()) as any).task.status, 'Completed');

      // Verify persisted comments hydrate on GET /tasks
      const afterFetch = await fetch(baseUrl, { headers: { Authorization: `Bearer ${emp1Token}` } });
      assert.equal(afterFetch.status, 200);
      const afterData: any = await afterFetch.json();
      assert.ok(afterData.tasks[0].comments.length >= 1);
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log(`\nALL ${passed}/${passed} MODULE 3 TASKS & KANBAN TESTS PASSED`);
}

runTests().catch((err) => {
  console.error('Module 3 test failed:', err);
  process.exit(1);
});
