"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const attendance_routes_1 = __importStar(require("./routes/attendance.routes"));
const leave_routes_1 = __importStar(require("./routes/leave.routes"));
const auth_1 = require("./middleware/auth");
const istTime_1 = require("./utils/istTime");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/attendance', attendance_routes_1.default);
app.use('/api/v1/leaves', leave_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 2: ATTENDANCE & LEAVE VERIFICATION SUITE ===');
    await runCase('IST calendar date & clock boundaries work across UTC midnight & shift cutoffs', () => {
        // 2026-12-30 19:00 UTC == 2026-12-31 00:30 IST (next day in India!)
        const afterIstMidnight = new Date('2026-12-30T19:00:00.000Z');
        strict_1.default.equal((0, istTime_1.getIstDateString)(afterIstMidnight), '2026-12-31');
        // 03:59 UTC == 09:29 IST (on time); 04:01 UTC == 09:31 IST (late)
        const onTimeIst = new Date('2026-12-30T03:59:00.000Z');
        const lateIst = new Date('2026-12-30T04:01:00.000Z');
        strict_1.default.deepEqual((0, istTime_1.getIstClockParts)(onTimeIst), { hour: 9, minute: 29, second: 0 });
        strict_1.default.equal((0, istTime_1.isIstLateArrival)(onTimeIst), false);
        strict_1.default.equal((0, istTime_1.isIstLateArrival)(lateIst), true);
        // 12:35 UTC == 18:05 IST (not early checkout); 12:25 UTC == 17:55 IST (early checkout)
        strict_1.default.equal((0, istTime_1.isIstEarlyCheckout)(new Date('2026-12-30T12:35:00.000Z')), false);
        strict_1.default.equal((0, istTime_1.isIstEarlyCheckout)(new Date('2026-12-30T12:25:00.000Z')), true);
        strict_1.default.ok((0, istTime_1.getIstTimeString)(onTimeIst).includes('09:29'));
    });
    await runCase('Working hours & leave day/type calculations are accurate', () => {
        strict_1.default.equal((0, attendance_routes_1.calculateHours)('09:30 AM', '06:30 PM', 60), 8);
        strict_1.default.equal((0, attendance_routes_1.calculateHours)('06:30 PM', '09:30 AM', 0), 0);
        strict_1.default.equal((0, leave_routes_1.calculateLeaveDays)('2026-12-30', '2026-12-30', true), 0.5);
        strict_1.default.equal((0, leave_routes_1.calculateLeaveDays)('2026-12-30', '2027-01-01', false), 3);
        strict_1.default.equal((0, leave_routes_1.normalizeLeaveType)('Paid Leave'), 'Earned Leave');
        strict_1.default.equal((0, leave_routes_1.normalizeLeaveType)('Unpaid'), 'Unpaid Leave');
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
    const attendanceRows = [];
    const leaveRows = [];
    const leaveBalances = [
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
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, empUser, otherEmpUser];
        return all.find(u => u.id === where.id || u.email === where.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({ status: 'Active', approvalStatus: 'Approved', department: 'Engineering' });
    db_1.prisma.employee.count = async () => 3;
    db_1.prisma.ewmsNotification.create = async ({ data }) => ({ id: 'notif-1', ...data });
    db_1.prisma.attendanceRecord.findFirst = async ({ where }) => {
        return attendanceRows.find(r => {
            if (where.date && r.date !== where.date)
                return false;
            if (where.employeeId?.in)
                return where.employeeId.in.includes(r.employeeId);
            if (where.employeeId)
                return r.employeeId === where.employeeId;
            return true;
        }) || null;
    };
    db_1.prisma.attendanceRecord.findUnique = async ({ where }) => {
        return attendanceRows.find(r => r.id === where.id) || null;
    };
    db_1.prisma.attendanceRecord.findMany = async ({ where }) => {
        return attendanceRows.filter(r => (!where?.date || r.date === where.date));
    };
    db_1.prisma.attendanceRecord.create = async ({ data }) => {
        // Mirror @@unique([employeeId, date])
        const dup = attendanceRows.find(r => r.employeeId === data.employeeId && r.date === data.date);
        if (dup) {
            const err = new Error('Unique constraint failed');
            err.code = 'P2002';
            throw err;
        }
        const row = { id: `att-${attendanceRows.length + 1}`, ...data };
        attendanceRows.push(row);
        return row;
    };
    db_1.prisma.attendanceRecord.update = async ({ where, data }) => {
        const idx = attendanceRows.findIndex(r => r.id === where.id);
        attendanceRows[idx] = { ...attendanceRows[idx], ...data };
        return attendanceRows[idx];
    };
    db_1.prisma.leaveRequest.findFirst = async ({ where }) => {
        return leaveRows.find(l => {
            if (where.status?.in && !where.status.in.includes(l.status))
                return false;
            if (where.startDate?.lte && l.startDate > where.startDate.lte)
                return false;
            if (where.endDate?.gte && l.endDate < where.endDate.gte)
                return false;
            if (where.OR) {
                return where.OR.some((c) => (c.employeeId?.in && c.employeeId.in.includes(l.employeeId)) ||
                    (c.employeeName?.equals && l.employeeName.toLowerCase() === c.employeeName.equals.toLowerCase()));
            }
            return true;
        }) || null;
    };
    db_1.prisma.leaveRequest.findUnique = async ({ where }) => leaveRows.find(l => l.id === where.id) || null;
    db_1.prisma.leaveRequest.findMany = async () => leaveRows;
    db_1.prisma.leaveRequest.create = async ({ data }) => {
        const row = { id: `lv-${leaveRows.length + 1}`, ...data };
        leaveRows.push(row);
        return row;
    };
    db_1.prisma.leaveRequest.update = async ({ where, data }) => {
        const idx = leaveRows.findIndex(l => l.id === where.id);
        leaveRows[idx] = { ...leaveRows[idx], ...data };
        return leaveRows[idx];
    };
    db_1.prisma.leaveBalance.findFirst = async ({ where }) => {
        return leaveBalances.find(b => {
            if (where?.OR) {
                return where.OR.some((c) => (c.employeeId && b.employeeId === c.employeeId) ||
                    (c.employeeName && b.employeeName === c.employeeName));
            }
            return b.employeeId === where.employeeId;
        }) || null;
    };
    db_1.prisma.leaveBalance.update = async ({ where, data }) => {
        const idx = leaveBalances.findIndex(b => b.id === where.id);
        leaveBalances[idx] = { ...leaveBalances[idx], ...data };
        return leaveBalances[idx];
    };
    db_1.prisma.$transaction = async (fn) => fn(db_1.prisma);
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const attUrl = `http://127.0.0.1:${addr.port}/api/v1/attendance`;
    const leaveUrl = `http://127.0.0.1:${addr.port}/api/v1/leaves`;
    const dirToken = (0, auth_1.signAuthToken)(directorUser);
    const empToken = (0, auth_1.signAuthToken)(empUser);
    const otherToken = (0, auth_1.signAuthToken)(otherEmpUser);
    try {
        await runCase('Unauthenticated attendance & leave requests return 401', async () => {
            strict_1.default.equal((await fetch(attUrl)).status, 401);
            strict_1.default.equal((await fetch(`${attUrl}/check-in`, { method: 'POST' })).status, 401);
            strict_1.default.equal((await fetch(leaveUrl)).status, 401);
        });
        await runCase('Unauthorized roles receive 403 on attendance summary, correction & leave review', async () => {
            strict_1.default.equal((await fetch(`${attUrl}/summary`, { headers: { Authorization: `Bearer ${empToken}` } })).status, 403);
            strict_1.default.equal((await fetch(`${attUrl}/att-1/correct`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
                body: JSON.stringify({ correctionRemarks: 'Tamper check' })
            })).status, 403);
            strict_1.default.equal((await fetch(`${leaveUrl}/lv-1/review`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
                body: JSON.stringify({ status: 'Approved' })
            })).status, 403);
        });
        await runCase('Concurrent double check-in creates exactly 1 row & blocks duplicate punch', async () => {
            const [r1, r2] = await Promise.all([
                fetch(`${attUrl}/check-in`, { method: 'POST', headers: { Authorization: `Bearer ${empToken}` } }),
                fetch(`${attUrl}/check-in`, { method: 'POST', headers: { Authorization: `Bearer ${empToken}` } })
            ]);
            const statuses = [r1.status, r2.status].sort();
            strict_1.default.deepEqual(statuses, [201, 400]);
            strict_1.default.equal(attendanceRows.length, 1);
            // Legacy /punch after check-in must check-out the SAME record (not create a 2nd record)
            const punchOut = await fetch(`${attUrl}/punch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
                body: JSON.stringify({ breakMinutes: 0 })
            });
            strict_1.default.equal(punchOut.status, 200);
            strict_1.default.equal(attendanceRows.length, 1);
            // Third punch same day must fail with 400
            const thirdPunch = await fetch(`${attUrl}/punch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${empToken}` },
                body: JSON.stringify({})
            });
            strict_1.default.equal(thirdPunch.status, 400);
            // Invalid negative breakMinutes rejected
            const badBreak = await fetch(`${attUrl}/check-out`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherToken}` },
                body: JSON.stringify({ breakMinutes: -10 })
            });
            strict_1.default.equal(badBreak.status, 400);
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
            strict_1.default.equal(applyRes.status, 201);
            const { leave } = await applyRes.json();
            strict_1.default.equal(leave.type, 'Earned Leave');
            strict_1.default.equal(leave.leaveDays, 2);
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
            strict_1.default.equal(overlapRes.status, 400);
            // Non-owner cannot cancel another employee's leave (403)
            const otherCancel = await fetch(`${leaveUrl}/${leave.id}/cancel`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${otherToken}` }
            });
            strict_1.default.equal(otherCancel.status, 403);
            // Director approves leave -> balance deducts from 15 to 13
            const approveRes = await fetch(`${leaveUrl}/${leave.id}/review`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
                body: JSON.stringify({ status: 'Approved' })
            });
            strict_1.default.equal(approveRes.status, 200);
            strict_1.default.equal(leaveBalances[0].earnedLeave, 13);
            // Re-approving same finalized leave via PUT /:id/status is blocked (400) -> no double deduction
            const reApprove = await fetch(`${leaveUrl}/${leave.id}/status`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
                body: JSON.stringify({ status: 'Approved' })
            });
            strict_1.default.equal(reApprove.status, 400);
            strict_1.default.equal(leaveBalances[0].earnedLeave, 13);
        });
    }
    finally {
        await new Promise(resolve => server.close(() => resolve()));
    }
    console.log(`\nALL ${passed}/${passed} MODULE 2 ATTENDANCE & LEAVE TESTS PASSED`);
}
runTests().catch((err) => {
    console.error('Module 2 test failed:', err);
    process.exit(1);
});
