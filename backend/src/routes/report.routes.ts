import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { enforceAdminIp } from '../middleware/security';
import { getIstDateString } from '../utils/istTime';
import { normalizeTaskStatus } from '../utils/taskStatus';

const router = Router();

// GET /api/v1/reports/workforce-summary (Executive & HR Only)
router.get('/workforce-summary', enforceAdminIp, authenticateToken, requireRole(['Super Admin', 'Director', 'Managing Director', 'CFO', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const todayStr = getIstDateString();
    const thirtyDaysAgoDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgoStr = getIstDateString(thirtyDaysAgoDate);

    // Employees, offers, tasks, invoices & time-sessions metrics derived straight from DB
    const [
      totalEmployees,
      pendingOnboarding,
      employeesList,
      offerLettersList,
      tasksList,
      invoicesList,
      timeSessionsList,
      openTicketsCount,
      pendingLeavesCount
    ] = await Promise.all([
      prisma.employee.count(),
      prisma.employee.count({
        where: {
          approvalStatus: {
            in: ['Pending Approval', 'Pending Director Approval']
          }
        }
      }),
      prisma.employee.findMany({
        select: {
          id: true,
          employeeId: true,
          name: true,
          department: true,
          role: true,
          joinDate: true,
          approvalStatus: true,
          status: true,
          createdAt: true
        }
      }),
      prisma.offerLetter.findMany({
        select: {
          id: true,
          status: true,
          department: true,
          ctcAnnual: true,
          createdAt: true
        }
      }),
      prisma.task.findMany({
        select: {
          id: true,
          title: true,
          status: true,
          assignedTo: true,
          department: true,
          projectName: true,
          dueDate: true,
          loggedHours: true,
          estimatedHours: true
        }
      }),
      prisma.invoice.findMany({
        select: {
          status: true,
          totalAmount: true,
          amount: true,
          paidAmount: true,
          taxAmount: true
        }
      }),
      prisma.taskTimeSession.findMany({
        select: {
          verifiedActiveMinutes: true
        }
      }),
      prisma.supportTicket.count({ where: { status: { in: ['Open', 'In Progress'] } } }),
      prisma.leaveRequest.count({ where: { status: 'Pending' } })
    ]);

    const newlyJoinedEmployees = employeesList.filter(e => {
      if (e.joinDate && e.joinDate >= thirtyDaysAgoStr) return true;
      const createdDate = new Date(e.createdAt).toISOString().split('T')[0];
      return createdDate >= thirtyDaysAgoStr;
    }).length;

    // Offer letters metrics
    const totalOffers = offerLettersList.length;
    const pendingOffers = offerLettersList.filter(o => o.status === 'Pending Approval').length;
    const approvedOffers = offerLettersList.filter(o => o.status === 'Approved').length;
    const rejectedOffers = offerLettersList.filter(o => o.status === 'Rejected').length;
    const acceptedOffers = offerLettersList.filter(o => o.status === 'Accepted').length;

    // Tasks metrics (canonical 9-stage normalization)
    const totalTasks = tasksList.length;
    const normalizedStatuses = tasksList.map(t => ({ ...t, status: normalizeTaskStatus(t.status) }));
    const pendingTasks = normalizedStatuses.filter(t => ['Backlog', 'To Do'].includes(t.status)).length;
    const inProgressTasks = normalizedStatuses.filter(t => t.status === 'In Progress').length;
    const underReviewTasks = normalizedStatuses.filter(t => t.status === 'In Review').length;
    const completedTasks = normalizedStatuses.filter(t => ['Approved', 'Completed'].includes(t.status)).length;
    const overdueTasks = normalizedStatuses.filter(t => {
      const isComplete = ['Approved', 'Completed', 'Cancelled'].includes(t.status);
      return !isComplete && t.dueDate && t.dueDate < todayStr;
    }).length;

    const activeEmployees = employeesList.filter(e => e.status === 'Active').length;
    const totalInvoiceValue = Math.round(invoicesList.reduce((s, inv) => s + Number(inv.totalAmount || inv.amount || 0), 0) * 100) / 100;
    const collectedRevenue = Math.round(invoicesList.reduce((s, inv) => {
      const total = Number(inv.totalAmount || inv.amount || 0);
      return s + Number(inv.paidAmount || (inv.status === 'Paid' ? total : 0));
    }, 0) * 100) / 100;
    const totalVerifiedHours = Math.round((timeSessionsList.reduce((s, ts) => s + Number(ts.verifiedActiveMinutes || 0), 0) / 60) * 100) / 100;

    res.json({
      summary: {
        dateIst: todayStr,
        totalEmployees,
        activeEmployees,
        newlyJoinedEmployees,
        pendingOnboarding,
        totalOffers,
        pendingOffers,
        approvedOffers,
        rejectedOffers,
        acceptedOffers,
        totalTasks,
        pendingTasks,
        inProgressTasks,
        underReviewTasks,
        completedTasks,
        overdueTasks,
        totalInvoiceValue,
        collectedRevenue,
        outstandingReceivables: Math.max(0, Math.round((totalInvoiceValue - collectedRevenue) * 100) / 100),
        totalVerifiedHours,
        openTicketsCount,
        pendingLeavesCount
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/reports/employee-performance (with filtering and strict ownership enforcement)
router.get('/employee-performance', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { employeeId, department, project, startDate, endDate, status } = req.query as Record<string, string>;
    const isLeadership = req.user?.role === 'Super Admin' || req.user?.role === 'Director' || req.user?.role === 'Project Manager' || req.user?.role === 'HR Manager';

    // Non-management employees can strictly only access their own performance data
    const targetEmployeeId = isLeadership ? employeeId : (req.user?.employeeId || req.user?.id);

    const whereTask: any = {};
    if (!isLeadership) {
      whereTask.assignedTo = req.user?.name;
    }

    if (department && department !== 'All') {
      whereTask.department = department;
    }
    if (project && project !== 'All') {
      whereTask.projectName = project;
    }
    if (status && status !== 'All') {
      whereTask.status = status;
    }
    if (startDate || endDate) {
      whereTask.dueDate = {};
      if (startDate) whereTask.dueDate.gte = startDate;
      if (endDate) whereTask.dueDate.lte = endDate;
    }

    const [employees, allTasks] = await Promise.all([
      prisma.employee.findMany({
        where: targetEmployeeId ? { OR: [{ id: targetEmployeeId }, { employeeId: targetEmployeeId }] } : {},
        select: {
          id: true,
          employeeId: true,
          name: true,
          department: true,
          role: true,
          workloadPercentage: true,
          performanceRating: true
        }
      }),
      prisma.task.findMany({
        where: whereTask,
        select: {
          id: true,
          title: true,
          status: true,
          assignedTo: true,
          department: true,
          projectName: true,
          dueDate: true,
          loggedHours: true,
          estimatedHours: true
        }
      })
    ]);

    const todayStr = getIstDateString();

    const performanceData = employees.map(emp => {
      const empTasks = allTasks.filter(t => {
        const assigned = (t.assignedTo || '').toLowerCase();
        const empName = (emp.name || '').toLowerCase();
        const eId = (emp.employeeId || '').toLowerCase();
        return (empName && assigned.includes(empName)) || (eId && assigned.includes(eId));
      });

      const empNormalized = empTasks.map(t => ({ ...t, status: normalizeTaskStatus(t.status) }));
      const total = empNormalized.length;
      const completed = empNormalized.filter(t => ['Approved', 'Completed'].includes(t.status)).length;
      const inProgress = empNormalized.filter(t => t.status === 'In Progress').length;
      const pending = empNormalized.filter(t => ['Backlog', 'To Do'].includes(t.status)).length;
      const underReview = empNormalized.filter(t => t.status === 'In Review').length;
      const overdue = empNormalized.filter(t => {
        const isDone = ['Approved', 'Completed', 'Cancelled'].includes(t.status);
        return !isDone && t.dueDate && t.dueDate < todayStr;
      }).length;

      const totalLoggedHours = empTasks.reduce((acc, t) => acc + (t.loggedHours || 0), 0);
      const completionRate = total > 0 ? Math.round((completed / total) * 100) : 100;

      return {
        employee: {
          id: emp.id,
          employeeId: emp.employeeId,
          name: emp.name,
          department: emp.department,
          role: emp.role,
          workloadPercentage: emp.workloadPercentage,
          performanceRating: emp.performanceRating
        },
        metrics: {
          totalTasks: total,
          completedTasks: completed,
          inProgressTasks: inProgress,
          pendingTasks: pending,
          underReviewTasks: underReview,
          overdueTasks: overdue,
          totalLoggedHours,
          completionRate
        }
      };
    });

    res.json({ performance: performanceData });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
