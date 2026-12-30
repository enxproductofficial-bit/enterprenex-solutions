import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import attendanceRoutes, { calculateHours } from './routes/attendance.routes';
import leaveRoutes, { calculateLeaveDays, normalizeLeaveType } from './routes/leave.routes';
import { signAuthToken } from './middleware/auth';
import { getIstDateString, getIstTimeString, getIstClockParts, isIstLateArrival, isIstEarlyCheckout } from './utils/istTime';

const app = express();
app.use(express.json());
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/leaves', leaveRoutes);

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('=== PHASE 3 MODULE 2: ATTENDANCE & LEAVE VERIFICATION SUITE ===');

  await runCase('IST calendar date & clock boundaries work across UTC midnight & shift cutoffs', () => {
    // 2026-12-30 19:00 UTC == 2026-12-31 00:30 IST (next day in India!)
    const afterIstMidnight = new Date('2026-12-30T19:00:00.000Z');
    assert.equal(getIstDateString(afterIstMidnight), '2026-12-31');

    // 03:59 UTC == 09:29 IST (on time); 04:01 UTC == 09:31 IST (late)
    const onTimeIst = new Date('2026-12-30T03:59:00.000Z');
    const lateIst = new Date('2026-12-30T04:01:00.000Z');
    assert.deepEqual(getIstClockParts(onTimeIst), { hour: 9, minute: 29, second: 0 });
    assert.equal(isIstLateArrival(onTimeIst), false);
    assert.equal(isIstLateArrival(lateIst), true);

    // 12:35 UTC == 18:05 IST (not early checkout); 12:25 UTC == 17:55 IST (early checkout)
    assert.equal(isIstEarlyCheckout(new Date('2026-12-30T12:35:00.000Z')), false);
    assert.equal(isIstEarlyCheckout(new Date('2026-12-30T12:25:00.000Z')), true);
    assert.ok(getIstTimeString(onTimeIst).includes('09:29'));
  });

  await runCase('Working hours & leave day/type calculations are accurate', () => {
    assert.equal(calculateHours('09:30 AM', '06:30 PM', 60), 8);
    assert.equal(calculateHours('06:30 PM', '09:30 AM', 0), 0);
    assert.equal(calculateLeaveDays('2026-12-30', '2026-12-30', true), 0.5);
    assert.equal(calculateLeaveDays('2026-12-30', '2027-01-01', false), 3);
    assert.equal(normalizeLeaveType('Paid Leave'), 'Earned Leave');
    assert.equal(normalizeLeaveType('Unpaid'), 'Unpaid Leave');
  });

  // Stateful in-memory DB stub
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

  const empUser = {
    id: 'u-emp-1',
    email: 'dev1@enterprenexsolution.com',
    role: 'Developer',
    name: 'Dev One',
    employeeId: 'ZCX-EMP-0101',
    department: 'Engineering',
    status: 'Active',
    password: 'hash-emp1',
    mustChangePassword: false
  };

  const otherEmpUser = {
    id: 'u-emp-2',
    email: 'dev2@enterprenexsolution.com',
    role: 'Developer',
    name: 'Dev Two',
    employeeId: 'ZCX-EMP-0102',
    department: 'Engineering',
    status: 'Active',
    password: 'hash-emp2',
    mustChangePassword: false
  };

  const attendanceRows: any[] = [];
  const leaveRows: any[] = [];
  const leaveBalances: any[] = [
    {
      id: 'lb-1',
      employeeId: empUser.employeeId,
      employeeName: empUser.name,
      year: 2026,
      casualLeave: 12,
      sickLeave: 10,
      earnedLeave: 15,
      emergencyLeave: 5,
      unpaidLeave: 0
    }
  ];

  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, empUser, otherEmpUser];
    return all.find(u => u.id === where.id || u.email === where.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({ status: 'Active', approvalStatus: 'Approved', department: 'Engineering' });
  (prisma.employee as any).count = async () => 3;
  (prisma.ewmsNotification as any).create = async ({ data }: any) => ({ id: 'notif-1', ...data });

  (prisma.attendanceRecord as any).findFirst = async ({ where }: any) => {
    return attendanceRows.find(r => {
      if (where.date && r.date !== where.date) return false;
      if (where.employeeId?.in) return where.employeeId.in.includes(r.employeeId);
      if (where.employeeId) return r.employeeId === where.employeeId;
      return true;
    }) || null;
  };
  (prisma.attendanceRecord as any).findUnique = async ({ where }: any) => {
    return attendanceRows.find(r => r.id === where.id) || null;
  };
  (prisma.attendanceRecord as any).findMany = async ({ where }: any) => {
    return attendanceRows.filter(r => (!where?.date || r.date === where.date));
  };
  (prisma.attendanceRecord as any).create = async ({ data }: any) => {
    // Mirror @@unique([employeeId, date])
    const dup = attendanceRows.find(r => r.employeeId === data.employeeId && r.date === data.date);
    if (dup) {
      const err: any = new Error('Unique constraint failed');
      err.code = 'P2002';
      throw err;
    }
    const row = { id: `att-${attendanceRows.length + 1}`, ...data };
    attendanceRows.push(row);
    return row;
  };
  (prisma.attendanceRecord as any).update = async ({ where, data }: any) => {
    const idx = attendanceRows.findIndex(r => r.id === where.id);
    attendanceRows[idx] = { ...attendanceRows[idx], ...data };
    return attendanceRows[idx];
  };

  (prisma.leaveRequest as any).findFirst = async ({ where }: any) => {
    return leaveRows.find(l => {
      if (where.status?.in && !where.status.in.includes(l.status)) return false;
      if (where.startDate?.lte && l.startDate > where.startDate.lte) return false;
      if (where.endDate?.gte && l.endDate < where.endDate.gte) return false;
      if (where.OR) {
        return where.OR.some((c: any) =>
          (c.employeeId?.in && c.employeeId.in.includes(l.employeeId)) ||
          (c.employeeName?.equals && l.employeeName.toLowerCase() === c.employeeName.equals.toLowerCase())
        );
      }
      return true;
    }) || null;
  };
  (prisma.leaveRequest as any).findUnique = async ({ where }: any) => leaveRows.find(l => l.id === where.id) || null;
  (prisma.leaveRequest as any).findMany = async () => leaveRows;
  (prisma.leaveRequest as any).create = async ({ data }: any) => {
    const row = { id: `lv-${leaveRows.length + 1}`, ...data };
    leaveRows.push(row);
    return row;
  };
  (prisma.leaveRequest as any).update = async ({ where, data }: any) => {
    const idx = leaveRows.findIndex(l => l.id === where.id);
    leaveRows[idx] = { ...leaveRows[idx], ...data };
    return leaveRows[idx];
  };

  (prisma.leaveBalance as any).findFirst = async ({ where }: any) => {
    return leaveBalances.find(b => {
      if (where?.OR) {
        return where.OR.some((c: any) =>
          (c.employeeId && b.employeeId === c.employeeId) ||
          (c.employeeName && b.employeeName === c.employeeName)
        );
      }
      return b.employeeId === where.employeeId;
    }) || null;
  };
  (prisma.leaveBalance as any).update = async ({ where, data }: any) => {
    const idx = leaveBalances.findIndex(b => b.id === where.id);
    leaveBalances[idx] = { ...leaveBalances[idx], ...data };
    return leaveBalances[idx];
  };
  (prisma as any).$transaction = async (fn: any) => fn(prisma);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const attUrl = `http://127.0.0.1:${addr.port}/api/v1/attendance`;
  const leaveUrl = `http://127.0.0.1:${addr.port}/api/v1/leaves`;

  const dirToken = signAuthToken(directorUser);
  const empToken = signAuthToken(empUser);
  const otherToken = signAuthToken(otherEmpUser);

  try {
    await runCase('Unauthenticated attendance & leave requests return 401', async () => {
      assert.equal((await fetch(attUrl)).status, 401);
      assert.equal((await fetch(`${attUrl}/check-in`, { method: 'POST' })).status, 401);
      assert.equal((await fetch(leaveUrl)).status, 401);
    });

    await runCase('Unauthorized roles receive 403 on attendance summary, correction & leave review', async () => {
      assert.equal(
        (await fetch(`${attUrl}/summary`, { headers: { Authorization: `Bearer ${empToken}` } })).status,
        403
      );
      assert.equal(
        (await fetch(`${attUrl}/att-1/correct`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
          body: JSON.stringify({ correctionRemarks: 'Tamper check' })
        })).status,
        403
      );
      assert.equal(
        (await fetch(`${leaveUrl}/lv-1/review`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
          body: JSON.stringify({ status: 'Approved' })
        })).status,
        403
      );
    });

    await runCase('Concurrent double check-in creates exactly 1 row & blocks duplicate punch', async () => {
      const [r1, r2] = await Promise.all([
        fetch(`${attUrl}/check-in`, { method: 'POST', headers: { Authorization: `Bearer ${empToken}` } }),
        fetch(`${attUrl}/check-in`, { method: 'POST', headers: { Authorization: `Bearer ${empToken}` } })
      ]);
      const statuses = [r1.status, r2.status].sort();
      assert.deepEqual(statuses, [201, 400]);
      assert.equal(attendanceRows.length, 1);

      // Legacy /punch after check-in must check-out the SAME record (not create a 2nd record)
      const punchOut = await fetch(`${attUrl}/punch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
        body: JSON.stringify({ breakMinutes: 0 })
      });
      assert.equal(punchOut.status, 200);
      assert.equal(attendanceRows.length, 1);

      // Third punch same day must fail with 400
      const thirdPunch = await fetch(`${attUrl}/punch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
        body: JSON.stringify({})
      });
      assert.equal(thirdPunch.status, 400);

      // Invalid negative breakMinutes rejected
      const badBreak = await fetch(`${attUrl}/check-out`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherToken}` },
        body: JSON.stringify({ breakMinutes: -10 })
      });
      assert.equal(badBreak.status, 400);
    });

    await runCase('Leave overlap rejected, Paid Leave deducts Earned Leave once, and non-owner cancel blocked', async () => {
      const applyRes = await fetch(`${leaveUrl}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
        body: JSON.stringify({
          type: 'Paid Leave',
          startDate: '2026-12-30',
          endDate: '2026-12-31',
          reason: 'Family vacation'
        })
      });
      assert.equal(applyRes.status, 201);
      const { leave }: any = await applyRes.json();
      assert.equal(leave.type, 'Earned Leave');
      assert.equal(leave.leaveDays, 2);

      // Overlapping leave rejected (400)
      const overlapRes = await fetch(`${leaveUrl}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
        body: JSON.stringify({
          type: 'Casual Leave',
          startDate: '2026-12-31',
          endDate: '2027-01-02',
          reason: 'Overlap test'
        })
      });
      assert.equal(overlapRes.status, 400);

      // Non-owner cannot cancel another employee's leave (403)
      const otherCancel = await fetch(`${leaveUrl}/${leave.id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${otherToken}` }
      });
      assert.equal(otherCancel.status, 403);

      // Director approves leave -> balance deducts from 15 to 13
      const approveRes = await fetch(`${leaveUrl}/${leave.id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
        body: JSON.stringify({ status: 'Approved' })
      });
      assert.equal(approveRes.status, 200);
      assert.equal(leaveBalances[0].earnedLeave, 13);

      // Re-approving same finalized leave via PUT /:id/status is blocked (400) -> no double deduction
      const reApprove = await fetch(`${leaveUrl}/${leave.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
        body: JSON.stringify({ status: 'Approved' })
      });
      assert.equal(reApprove.status, 400);
      assert.equal(leaveBalances[0].earnedLeave, 13);
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log(`\nALL ${passed}/${passed} MODULE 2 ATTENDANCE & LEAVE TESTS PASSED`);
}

runTests().catch((err) => {
  console.error('Module 2 test failed:', err);
  process.exit(1);
});
