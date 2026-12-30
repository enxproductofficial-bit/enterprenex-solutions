"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_1 = require("../middleware/security");
const taskStatus_1 = require("../utils/taskStatus");
const router = (0, express_1.Router)();
// GET /api/v1/reports/workforce-summary (Executive & HR Only)
router.get('/workforce-summary', security_1.enforceAdminIp, auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Project Manager', 'HR Manager']), async (req, res) => {
    try {
        const today = new Date();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);
        const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0];
        const todayStr = today.toISOString().split('T')[0];
        // Employees metrics
        const [totalEmployees, pendingOnboarding, employeesList, offerLettersList, tasksList] = await Promise.all([
            db_1.prisma.employee.count(),
            db_1.prisma.employee.count({
                where: {
                    approvalStatus: {
                        in: ['Pending Approval', 'Pending Director Approval']
                    }
                }
            }),
            db_1.prisma.employee.findMany({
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
            db_1.prisma.offerLetter.findMany({
                select: {
                    id: true,
                    status: true,
                    department: true,
                    ctcAnnual: true,
                    createdAt: true
                }
            }),
            db_1.prisma.task.findMany({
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
        const newlyJoinedEmployees = employeesList.filter(e => {
            if (e.joinDate && e.joinDate >= thirtyDaysAgoStr)
                return true;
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
        const normalizedStatuses = tasksList.map(t => ({ ...t, status: (0, taskStatus_1.normalizeTaskStatus)(t.status) }));
        const pendingTasks = normalizedStatuses.filter(t => ['Backlog', 'To Do'].includes(t.status)).length;
        const inProgressTasks = normalizedStatuses.filter(t => t.status === 'In Progress').length;
        const underReviewTasks = normalizedStatuses.filter(t => t.status === 'In Review').length;
        const completedTasks = normalizedStatuses.filter(t => ['Approved', 'Completed'].includes(t.status)).length;
        const overdueTasks = normalizedStatuses.filter(t => {
            const isComplete = ['Approved', 'Completed', 'Cancelled'].includes(t.status);
            return !isComplete && t.dueDate && t.dueDate < todayStr;
        }).length;
        res.json({
            summary: {
                totalEmployees,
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
                overdueTasks
            }
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// GET /api/v1/reports/employee-performance (with filtering and strict ownership enforcement)
router.get('/employee-performance', auth_1.authenticateToken, async (req, res) => {
    try {
        const { employeeId, department, project, startDate, endDate, status } = req.query;
        const isLeadership = req.user?.role === 'Super Admin' || req.user?.role === 'Director' || req.user?.role === 'Project Manager' || req.user?.role === 'HR Manager';
        // Non-management employees can strictly only access their own performance data
        const targetEmployeeId = isLeadership ? employeeId : (req.user?.employeeId || req.user?.id);
        const whereTask = {};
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
            if (startDate)
                whereTask.dueDate.gte = startDate;
            if (endDate)
                whereTask.dueDate.lte = endDate;
        }
        const [employees, allTasks] = await Promise.all([
            db_1.prisma.employee.findMany({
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
            db_1.prisma.task.findMany({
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
        const todayStr = new Date().toISOString().split('T')[0];
        const performanceData = employees.map(emp => {
            const empTasks = allTasks.filter(t => {
                const assigned = (t.assignedTo || '').toLowerCase();
                const empName = (emp.name || '').toLowerCase();
                const eId = (emp.employeeId || '').toLowerCase();
                return (empName && assigned.includes(empName)) || (eId && assigned.includes(eId));
            });
            const empNormalized = empTasks.map(t => ({ ...t, status: (0, taskStatus_1.normalizeTaskStatus)(t.status) }));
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
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
exports.default = router;
