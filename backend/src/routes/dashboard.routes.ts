import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { enforceAdminIp } from '../middleware/security';
import { getIstDateString } from '../utils/istTime';
import { normalizeTaskStatus } from '../utils/taskStatus';

const router = Router();

// GET /api/v1/dashboard/workspace (Unified Employee "My Workspace" hub)
router.get('/workspace', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id || '';
    const userEmail = req.user?.email || '';
    const userName = req.user?.name || '';
    const today = getIstDateString();

    // 1. Today's attendance
    const todayAttendance = await prisma.attendanceRecord.findFirst({
      where: {
        date: today,
        OR: [{ employeeId: userId }, { employeeName: userName }]
      }
    });

    // 2. Active tasks assigned to user
    const tasks = await prisma.task.findMany({
      where: {
        OR: [
          { assignedTo: userName },
          { assignedTo: { contains: userName } }
        ]
      },
      orderBy: { dueDate: 'asc' },
      take: 10
    });

    // 3. User's leave balance
    let leaveBalance = await prisma.leaveBalance.findFirst({
      where: {
        OR: [{ employeeId: userId }, { employeeName: userName }]
      }
    });

    if (!leaveBalance) {
      leaveBalance = {
        id: 'default',
        employeeId: userId,
        employeeName: userName,
        year: 2026,
        casualLeave: 12,
        sickLeave: 10,
        earnedLeave: 15,
        emergencyLeave: 5,
        unpaidLeave: 0,
        createdAt: new Date(),
        updatedAt: new Date()
      };
    }

    // 4. Pending / recent leaves
    const recentLeaves = await prisma.leaveRequest.findMany({
      where: {
        OR: [{ employeeId: userId }, { employeeName: userName }]
      },
      orderBy: { createdAt: 'desc' },
      take: 5
    });

    // 5. Active announcements
    const allAnnouncements = await prisma.companyAnnouncement.findMany({
      where: { isArchived: false },
      orderBy: { publishedAt: 'desc' },
      take: 5
    });

    const announcements = allAnnouncements.map(a => {
      const readList = a.readByJson ? JSON.parse(a.readByJson) : [];
      return {
        ...a,
        hasRead: readList.includes(userId)
      };
    });

    // 6. Upcoming meetings
    const meetings = await prisma.scheduledMeeting.findMany({
      where: { status: 'Scheduled' },
      orderBy: { meetingTime: 'asc' },
      take: 5
    });

    // 7. Allocated assets
    const assets = await prisma.asset.findMany({
      where: {
        assignedToEmployeeId: req.user?.employeeId || userId
      }
    });

    res.json({
      employee: {
        id: userId,
        name: userName,
        email: userEmail,
        role: req.user?.role,
        department: req.user?.department || 'Engineering'
      },
      todayAttendance,
      tasks,
      leaveBalance,
      recentLeaves,
      announcements,
      meetings,
      assets
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/v1/dashboard/executive (Executive & C-Suite summary telemetry - Role Guarded)
router.get('/executive', enforceAdminIp, authenticateToken, requireRole(['Super Admin', 'Director', 'Managing Director', 'CFO', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const today = getIstDateString();

    const [
      totalEmployees,
      pendingOnboarding,
      pendingOfferLetters,
      totalProjects,
      allTasks,
      todayAttendance,
      pendingLeaves,
      pendingExpenses,
      invoices,
      expenses
    ] = await Promise.all([
      prisma.employee.count({ where: { status: 'Active' } }),
      prisma.employee.count({ where: { approvalStatus: { in: ['Pending Approval', 'Pending Director Approval'] } } }),
      prisma.offerLetter.count({ where: { status: 'Pending Approval' } }),
      prisma.project.count({ where: { status: { in: ['Active', 'Planning'] } } }),
      prisma.task.findMany({ select: { status: true, loggedHours: true } }),
      prisma.attendanceRecord.findMany({ where: { date: today } }),
      prisma.leaveRequest.count({ where: { status: 'Pending' } }),
      prisma.expense.count({ where: { status: 'Pending' } }),
      prisma.invoice.findMany({ select: { status: true, totalAmount: true, amount: true, paidAmount: true, taxAmount: true } }),
      prisma.expense.findMany({ select: { amount: true } })
    ]);

    const activeTasks = allTasks.filter(t => !['Completed', 'Approved', 'Cancelled'].includes(normalizeTaskStatus(t.status))).length;
    const totalLoggedHours = Math.round(allTasks.reduce((sum, t) => sum + Number(t.loggedHours || 0), 0) * 100) / 100;

    const presentCount = todayAttendance.filter(r => ['Present', 'Late', 'Half Day'].includes(r.status)).length;
    const lateCount = todayAttendance.filter(r => r.isLate || r.status === 'Late').length;

    const totalInvoiced = invoices.reduce((s, inv) => s + Number(inv.totalAmount || inv.amount || 0), 0);
    const collectedRevenue = invoices.reduce((s, inv) => {
      const total = Number(inv.totalAmount || inv.amount || 0);
      const paid = Number(inv.paidAmount || (inv.status === 'Paid' ? total : 0));
      return s + paid;
    }, 0);
    const outstandingReceivables = Math.max(0, Math.round((totalInvoiced - collectedRevenue) * 100) / 100);
    const totalExpensesAmount = Math.round(expenses.reduce((s, e) => s + Number(e.amount || 0), 0) * 100) / 100;

    res.json({
      summary: {
        dateIst: today,
        totalEmployees,
        pendingOnboarding,
        pendingOfferLetters,
        totalProjects,
        activeTasks,
        totalLoggedHours,
        presentToday: presentCount,
        lateToday: lateCount,
        pendingLeaves,
        pendingExpenses,
        totalInvoiced,
        collectedRevenue,
        outstandingReceivables,
        totalExpensesAmount
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

