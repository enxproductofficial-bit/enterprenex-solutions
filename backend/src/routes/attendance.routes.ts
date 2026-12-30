import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest, isDirectorUser, isHrUser, isManagerUser } from '../middleware/auth';
import { emitNotification } from '../services/notification.service';
import { authMutex } from '../services/authSecurity.service';
import { getIstDateString, getIstTimeString, isIstLateArrival, isIstEarlyCheckout } from '../utils/istTime';

const router = Router();

// Helper: Calculate working hours between two HH:MM AM/PM strings
export function calculateHours(checkIn: string, checkOut: string, breakMinutes: number = 0): number {
  try {
    const parseTime = (t: string) => {
      const parts = t.trim().match(/(\d+):(\d+)\s*(AM|PM)?/i);
      if (!parts) return null;
      let hours = parseInt(parts[1], 10);
      const minutes = parseInt(parts[2], 10);
      const meridian = parts[3] ? parts[3].toUpperCase() : null;
      if (meridian === 'PM' && hours < 12) hours += 12;
      if (meridian === 'AM' && hours === 12) hours = 0;
      return hours * 60 + minutes;
    };

    const inMins = parseTime(checkIn);
    const outMins = parseTime(checkOut);
    if (inMins === null || outMins === null || outMins <= inMins) return 0;
    const totalWorkingMins = Math.max(0, outMins - inMins - Math.max(0, breakMinutes));
    return Math.round((totalWorkingMins / 60) * 10) / 10;
  } catch {
    return 0;
  }
}

function getAttendanceIdentity(user: AuthRequest['user']) {
  const canonicalEmployeeId = user?.employeeId || user?.id || 'unknown';
  const lookupIds = Array.from(new Set([user?.employeeId, user?.id].filter(Boolean) as string[]));
  const userName = user?.name || 'Staff Member';
  const dept = user?.department || 'Engineering';
  return { canonicalEmployeeId, lookupIds, userName, dept };
}

async function findTodayAttendance(lookupIds: string[], date: string) {
  if (lookupIds.length === 0) return null;
  return prisma.attendanceRecord.findFirst({
    where: {
      date,
      employeeId: { in: lookupIds }
    }
  });
}

async function performCheckIn(req: AuthRequest, res: Response): Promise<void> {
  const { canonicalEmployeeId, lookupIds, userName, dept } = getAttendanceIdentity(req.user);
  const now = new Date();
  const today = getIstDateString(now);
  const timeStr = getIstTimeString(now);
  const mutexKey = `att:${canonicalEmployeeId}:${today}`;

  await authMutex.runExclusive(mutexKey, async () => {
    const existing = await findTodayAttendance(lookupIds, today);
    if (existing) {
      res.status(400).json({ error: 'You have already checked in today.', record: existing });
      return;
    }

    const isLate = isIstLateArrival(now);

    try {
      const record = await prisma.attendanceRecord.create({
        data: {
          employeeId: canonicalEmployeeId,
          employeeName: userName,
          department: dept,
          date: today,
          checkIn: timeStr,
          checkOut: '-',
          status: isLate ? 'Late' : 'Present',
          isLate,
          workingHours: 0,
          breakMinutes: 0
        }
      });

      res.status(201).json({
        message: `Check-in recorded at ${timeStr} IST.${isLate ? ' (Marked as Late Arrival)' : ''}`,
        record
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        res.status(400).json({ error: 'Duplicate punch prevented: You have already checked in today.' });
        return;
      }
      throw err;
    }
  });
}

async function performCheckOut(req: AuthRequest, res: Response): Promise<void> {
  const { canonicalEmployeeId, lookupIds } = getAttendanceIdentity(req.user);
  const rawBreak = req.body?.breakMinutes ?? 0;
  const breakMinutes = Number(rawBreak);
  if (Number.isNaN(breakMinutes) || breakMinutes < 0 || breakMinutes > 480) {
    res.status(400).json({ error: 'breakMinutes must be a valid number between 0 and 480.' });
    return;
  }

  const now = new Date();
  const today = getIstDateString(now);
  const timeStr = getIstTimeString(now);
  const mutexKey = `att:${canonicalEmployeeId}:${today}`;

  await authMutex.runExclusive(mutexKey, async () => {
    const existing = await findTodayAttendance(lookupIds, today);
    if (!existing) {
      res.status(400).json({ error: 'Cannot check out without an active check-in record for today.' });
      return;
    }

    if (existing.checkOut && existing.checkOut !== '-') {
      res.status(400).json({ error: 'Check-out has already been completed for today.', record: existing });
      return;
    }

    const workingHours = calculateHours(existing.checkIn || timeStr, timeStr, breakMinutes);
    const isEarlyCheckout = isIstEarlyCheckout(now);

    const updated = await prisma.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        checkOut: timeStr,
        workingHours,
        breakMinutes,
        isEarlyCheckout,
        status: workingHours < 4 ? 'Half Day' : existing.status
      }
    });

    res.json({
      message: `Check-out recorded at ${timeStr} IST. Total logged working time: ${workingHours} hrs.`,
      record: updated
    });
  });
}

// GET /api/v1/attendance (List records with optional filtering)
router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isDirectorOrHr = isDirectorUser(req.user) || isHrUser(req.user) || isManagerUser(req.user);
    const { employeeId, department, date, month } = req.query as Record<string, string>;

    const where: any = {};

    if (!isDirectorOrHr) {
      const { lookupIds } = getAttendanceIdentity(req.user);
      where.OR = [
        ...(lookupIds.length > 0 ? [{ employeeId: { in: lookupIds } }] : []),
        ...(req.user?.name ? [{ employeeName: { equals: req.user.name, mode: 'insensitive' } }] : [])
      ];
    } else {
      if (employeeId) where.employeeId = employeeId;
      if (department) where.department = department;
    }

    if (date) where.date = date;
    if (month) where.date = { startsWith: month }; // format: YYYY-MM

    const records = await prisma.attendanceRecord.findMany({
      where,
      orderBy: { date: 'desc' }
    });

    res.json({ attendance: records });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/attendance/summary (Executive & HR overview stats in IST)
router.get('/summary', authenticateToken, requireRole(['Super Admin', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const today = getIstDateString();
    const todayRecords = await prisma.attendanceRecord.findMany({
      where: { date: today }
    });

    const present = todayRecords.filter(r => r.status === 'Present' || r.status === 'Late').length;
    const late = todayRecords.filter(r => r.isLate).length;
    const halfDay = todayRecords.filter(r => r.status === 'Half Day').length;
    const onLeave = todayRecords.filter(r => r.status === 'On Leave').length;
    const totalEmployees = await prisma.employee.count({ where: { status: 'Active' } });
    const absent = Math.max(0, totalEmployees - (present + halfDay + onLeave));

    res.json({
      date: today,
      timezone: 'Asia/Kolkata',
      totalEmployees,
      present,
      late,
      halfDay,
      absent,
      onLeave,
      attendanceRate: totalEmployees > 0 ? Math.round(((present + halfDay * 0.5) / totalEmployees) * 100) : 100
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/attendance/check-in
router.post('/check-in', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await performCheckIn(req, res);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/attendance/check-out
router.post('/check-out', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await performCheckOut(req, res);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/attendance/:id/correct (HR / Director manual correction with mandatory remarks)
router.patch('/:id/correct', authenticateToken, requireRole(['Super Admin', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { checkIn, checkOut, status, breakMinutes, correctionRemarks } = req.body;

    if (!correctionRemarks || correctionRemarks.trim().length < 5) {
      res.status(400).json({ error: 'A mandatory justification remark (minimum 5 characters) is required for attendance modifications.' });
      return;
    }

    const existing = await prisma.attendanceRecord.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }

    const resolvedBreak = breakMinutes !== undefined ? Number(breakMinutes) : (existing.breakMinutes || 0);
    if (Number.isNaN(resolvedBreak) || resolvedBreak < 0 || resolvedBreak > 480) {
      res.status(400).json({ error: 'breakMinutes must be between 0 and 480.' });
      return;
    }

    const effectiveIn = checkIn || existing.checkIn;
    const effectiveOut = checkOut || existing.checkOut;
    const workingHours = effectiveIn && effectiveOut && effectiveOut !== '-'
      ? calculateHours(effectiveIn, effectiveOut, resolvedBreak)
      : existing.workingHours;

    const updated = await prisma.attendanceRecord.update({
      where: { id },
      data: {
        checkIn: effectiveIn,
        checkOut: effectiveOut,
        status: status || existing.status,
        breakMinutes: resolvedBreak,
        workingHours,
        correctionRemarks,
        correctedBy: req.user?.name || 'HR Admin',
        correctedAt: new Date()
      }
    });

    await emitNotification({
      type: 'ATTENDANCE_CORRECTED',
      title: 'Attendance Record Corrected',
      message: `Your attendance record for ${updated.date} was updated by ${req.user?.name || 'HR'}: ${correctionRemarks}`,
      recipientRole: 'Team Member',
      recipientEmployeeId: updated.employeeId,
      actionUrl: '/admin/team'
    });

    res.json({
      message: 'Attendance record corrected successfully.',
      record: updated
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Unified punch endpoint (atomic check-in on first punch of IST day, check-out on second, blocks duplicates)
router.post('/punch', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { canonicalEmployeeId, lookupIds } = getAttendanceIdentity(req.user);
    const today = getIstDateString();
    const mutexKey = `att:${canonicalEmployeeId}:${today}`;

    // Inspect within mutex whether today's record exists, then delegate to check-in or check-out
    const existing = await authMutex.runExclusive(mutexKey, async () => {
      return await findTodayAttendance(lookupIds, today);
    });

    if (!existing) {
      await performCheckIn(req, res);
      return;
    }

    await performCheckOut(req, res);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
