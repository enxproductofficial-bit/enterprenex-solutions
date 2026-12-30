"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_1 = require("../middleware/security");
const istTime_1 = require("../utils/istTime");
const taskStatus_1 = require("../utils/taskStatus");
const notification_service_1 = require("../services/notification.service");
const security_service_1 = require("../services/security.service");
const router = (0, express_1.Router)();
const isTaskLeadership = (user) => (0, auth_1.isDirectorUser)(user) || (0, auth_1.isHrUser)(user) || (0, auth_1.isManagerUser)(user);
const isTaskAssignee = (user, assignedTo) => {
    if (!user || !assignedTo)
        return false;
    const target = assignedTo.toLowerCase();
    return Boolean((user.employeeId && target.includes(user.employeeId.toLowerCase())) ||
        (user.name && target.includes(user.name.toLowerCase())) ||
        (user.email && target.includes(user.email.toLowerCase())));
};
// GET /api/tasks (Leadership sees all; employees see only tasks assigned to them)
router.get('/', auth_1.authenticateToken, async (req, res) => {
    try {
        const isLeadership = isTaskLeadership(req.user);
        const orFilters = [];
        if (!isLeadership) {
            if (req.user?.name)
                orFilters.push({ assignedTo: { contains: req.user.name, mode: 'insensitive' } });
            if (req.user?.email)
                orFilters.push({ assignedTo: { contains: req.user.email, mode: 'insensitive' } });
            if (req.user?.employeeId)
                orFilters.push({ assignedTo: { contains: req.user.employeeId, mode: 'insensitive' } });
        }
        const tasks = await db_1.prisma.task.findMany({
            where: isLeadership ? {} : (orFilters.length > 0 ? { OR: orFilters } : { id: '__none__' }),
            orderBy: { createdAt: 'desc' }
        });
        const taskIds = tasks.map(t => t.id);
        const taskComments = taskIds.length > 0
            ? await db_1.prisma.taskComment.findMany({
                where: { taskId: { in: taskIds } },
                orderBy: { createdAt: 'asc' }
            })
            : [];
        const commentsMap = new Map();
        for (const c of taskComments) {
            const list = commentsMap.get(c.taskId) || [];
            list.push(c);
            commentsMap.set(c.taskId, list);
        }
        const formatted = tasks.map(t => ({
            ...t,
            status: (0, taskStatus_1.normalizeTaskStatus)(t.status),
            subtasks: t.subtasksJson ? JSON.parse(t.subtasksJson) : [],
            tags: t.tagsJson ? JSON.parse(t.tagsJson) : [],
            attachments: t.attachmentsJson ? JSON.parse(t.attachmentsJson) : [],
            supportingDocuments: t.supportingDocumentsJson ? JSON.parse(t.supportingDocumentsJson) : [],
            comments: commentsMap.get(t.id) || [],
            acceptanceCriteria: []
        }));
        res.json({ tasks: formatted });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// GET /api/tasks/timesheets (Role-scoped time session audit log for employees & leadership)
router.get('/timesheets', auth_1.authenticateToken, async (req, res) => {
    try {
        const isLeadership = isTaskLeadership(req.user);
        const { employee, taskId } = req.query;
        const where = {};
        if (taskId)
            where.taskId = taskId;
        if (!isLeadership) {
            const orFilters = [];
            if (req.user?.name)
                orFilters.push({ employeeName: { contains: req.user.name, mode: 'insensitive' } });
            if (req.user?.employeeId)
                orFilters.push({ employeeName: { contains: req.user.employeeId, mode: 'insensitive' } });
            where.OR = orFilters.length > 0 ? orFilters : [{ id: '__none__' }];
        }
        else if (employee) {
            where.employeeName = { contains: employee, mode: 'insensitive' };
        }
        const sessions = await db_1.prisma.taskTimeSession.findMany({
            where,
            orderBy: { startedAt: 'desc' },
            take: 200
        });
        const taskIds = Array.from(new Set(sessions.map(s => s.taskId).filter(Boolean)));
        const relatedTasks = taskIds.length > 0
            ? await db_1.prisma.task.findMany({
                where: { id: { in: taskIds } },
                select: {
                    id: true,
                    title: true,
                    projectName: true,
                    assignedTo: true,
                    department: true,
                    status: true,
                    loggedHours: true
                }
            })
            : [];
        const taskMap = new Map(relatedTasks.map(t => [t.id, t]));
        const enrichedSessions = sessions.map(s => ({
            ...s,
            task: taskMap.get(s.taskId) || null
        }));
        const summary = sessions.reduce((acc, s) => {
            acc.totalSessions += 1;
            acc.totalVerifiedMinutes += s.verifiedActiveMinutes;
            acc.totalIdleMinutes += s.idleMinutes;
            acc.totalDurationMinutes += s.durationMinutes;
            if (s.isTamperFlagged)
                acc.tamperFlaggedCount += 1;
            return acc;
        }, {
            totalSessions: 0,
            totalVerifiedMinutes: 0,
            totalIdleMinutes: 0,
            totalDurationMinutes: 0,
            totalVerifiedHours: 0,
            tamperFlaggedCount: 0
        });
        summary.totalVerifiedHours = Math.round((summary.totalVerifiedMinutes / 60) * 100) / 100;
        res.json({ sessions: enrichedSessions, summary });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks (Create task - HR or Director Assignment)
router.post('/', auth_1.authenticateToken, async (req, res) => {
    try {
        const data = req.body;
        const user = req.user;
        const isDirector = user?.role === 'Super Admin' || user?.role === 'Director' || user?.role === 'Managing Director';
        const isHr = user?.role === 'HR' || user?.role === 'HR Manager' || user?.role === 'Project Manager' || user?.department === 'Human Resources';
        if (!isDirector && !isHr) {
            res.status(403).json({ error: 'Access forbidden: Only HR or Director can assign enterprise tasks.' });
            return;
        }
        if (!data.title || !data.assignedTo || !data.dueDate) {
            res.status(400).json({ error: 'Task Title, Assigned Employee, and Due Date are required.' });
            return;
        }
        if (data.status !== undefined && !(0, taskStatus_1.isValidTaskStatusInput)(data.status)) {
            res.status(400).json({ error: 'Invalid task status. Must be one of the canonical 9-stage Kanban statuses.' });
            return;
        }
        const assignedByRole = isDirector ? 'Director' : (user?.role === 'HR Manager' ? 'HR' : 'Project Manager');
        const assignedByName = user?.name || (isDirector ? 'Managing Director' : 'HR Lead');
        const normalizedInitialStatus = data.status ? (0, taskStatus_1.normalizeTaskStatus)(data.status) : 'To Do';
        const task = await db_1.prisma.task.create({
            data: {
                title: data.title,
                description: data.description || '',
                projectId: data.projectId || 'prj-internal',
                projectName: data.projectName || 'Internal Operations',
                assignedTo: data.assignedTo,
                department: data.department || 'Engineering',
                assignedBy: data.assignedBy || assignedByName,
                assignedByRole,
                reviewer: data.reviewer || (isDirector ? 'Managing Director' : assignedByName),
                priority: data.priority || 'Medium',
                status: normalizedInitialStatus,
                startDate: data.startDate || (0, istTime_1.getIstDateString)(),
                dueDate: data.dueDate,
                estimatedHours: Number(data.estimatedHours || 8),
                tagsJson: JSON.stringify(data.tags || ['Enterprise Task', data.department || 'Operations']),
                attachmentsJson: JSON.stringify(data.attachments || []),
                subtasksJson: JSON.stringify(data.subtasks || [
                    { id: 'st-1', title: 'Review specifications & requirements', completed: false },
                    { id: 'st-2', title: 'Execute implementation & verify quality', completed: false },
                    { id: 'st-3', title: 'Submit deliverable with remarks & attachments', completed: false }
                ])
            }
        });
        // Notify assigned employee
        await (0, notification_service_1.notifyTaskAssigned)(task.id, task.title, task.assignedTo, task.assignedTo, task.assignedBy || assignedByName, task.dueDate);
        await (0, security_service_1.logAuditSecurityEntry)({
            action: 'TASK_ASSIGNED',
            category: 'Operations Governance',
            details: `Task "${task.title}" assigned to ${task.assignedTo} by ${task.assignedBy} (${assignedByRole}). Due: ${task.dueDate}.`,
            actor: user?.name || 'Authorized Lead'
        });
        res.status(201).json({
            message: `Task "${task.title}" assigned successfully to ${task.assignedTo}.`,
            task
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/submit (Employee submits completed task with remarks & docs)
router.post('/:id/submit', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { completionRemarks, supportingDocuments } = req.body;
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only submit deliverables for tasks assigned to you.' });
            return;
        }
        if (Array.isArray(supportingDocuments)) {
            for (const docUrl of supportingDocuments) {
                const urlCheck = (0, security_1.validateSafeDocumentUrl)(typeof docUrl === 'string' ? docUrl : docUrl?.url);
                if (!urlCheck.valid) {
                    res.status(400).json({ error: urlCheck.reason || 'Invalid supporting document URL.' });
                    return;
                }
            }
        }
        const updated = await db_1.prisma.task.update({
            where: { id },
            data: {
                status: 'In Review',
                completionRemarks: completionRemarks || 'Task completed and submitted for review.',
                supportingDocumentsJson: JSON.stringify(supportingDocuments || []),
                submittedAt: new Date()
            }
        });
        await (0, notification_service_1.notifyTaskCompletedSubmitted)(task.id, task.title, req.user?.name || task.assignedTo, task.assignedBy || 'Lead');
        // Also append to task comments
        await db_1.prisma.taskComment.create({
            data: {
                taskId: id,
                author: req.user?.name || 'Assignee',
                text: `🚀 TASK SUBMITTED FOR REVIEW: ${completionRemarks || 'Work completed. Awaiting review.'}`
            }
        });
        await (0, security_service_1.logAuditSecurityEntry)({
            action: 'TASK_SUBMITTED_FOR_REVIEW',
            category: 'Workforce Operations',
            details: `Task "${task.title}" submitted as completed by ${req.user?.name || task.assignedTo}.`,
            actor: req.user?.name || task.assignedTo
        });
        res.json({
            message: 'Task submitted for review successfully.',
            task: updated
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/director-review (HR/Director Review: Approve or Reject task)
router.post('/:id/director-review', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { action, remarks } = req.body; // action: 'Approve' | 'Reject'
        const user = req.user;
        const isDirectorOrManager = user?.role === 'Super Admin' ||
            user?.role === 'Director' ||
            user?.role === 'Project Manager' ||
            user?.role === 'HR Manager';
        if (!isDirectorOrManager) {
            res.status(403).json({ error: 'Access forbidden: Only HR or Director can review task submissions.' });
            return;
        }
        if (!action || !['Approve', 'Reject'].includes(action)) {
            res.status(400).json({ error: 'Action must be Approve or Reject.' });
            return;
        }
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const isApprove = action === 'Approve';
        const newStatus = isApprove ? 'Completed' : 'Revision Required';
        const updated = await db_1.prisma.task.update({
            where: { id },
            data: {
                status: newStatus,
                reviewNotes: remarks || (isApprove ? 'Approved by Lead.' : 'Revisions required.'),
                reviewedBy: user?.name || 'Lead',
                reviewedAt: new Date()
            }
        });
        await (0, notification_service_1.notifyTaskReviewed)(task.id, task.title, isApprove, remarks, task.assignedTo);
        // Comment to thread
        await db_1.prisma.taskComment.create({
            data: {
                taskId: id,
                author: user?.name || 'Reviewer',
                text: isApprove
                    ? `✅ TASK APPROVED & COMPLETED: ${remarks || 'Deliverable verified and signed off.'}`
                    : `❌ REVISIONS REQUIRED: ${remarks || 'Please update and resubmit.'}`
            }
        });
        await (0, security_service_1.logAuditSecurityEntry)({
            action: `TASK_REVIEW_${action.toUpperCase()}`,
            category: 'Operations Review',
            details: `Task "${task.title}" was ${newStatus} by ${user?.name}. Remarks: ${remarks || 'None'}.`,
            actor: user?.name || 'Lead'
        });
        res.json({
            message: `Task submission ${isApprove ? 'Approved and marked Completed' : 'Returned with revision remarks'}.`,
            task: updated
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PUT /api/tasks/:id/reassign (Director or HR Reassignment)
router.put('/:id/reassign', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { assignedTo, dueDate, priority, notes } = req.body;
        const user = req.user;
        const isDirectorOrManager = user?.role === 'Super Admin' ||
            user?.role === 'Project Manager' ||
            user?.role === 'HR Manager';
        if (!isDirectorOrManager) {
            res.status(403).json({ error: 'Access forbidden: Only HR or Director can reassign tasks.' });
            return;
        }
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const updated = await db_1.prisma.task.update({
            where: { id },
            data: {
                assignedTo,
                dueDate: dueDate || task.dueDate,
                priority: priority || task.priority,
                status: 'To Do',
                reviewNotes: notes ? `Reassigned by ${user?.name}: ${notes}` : task.reviewNotes
            }
        });
        await (0, notification_service_1.notifyTaskAssigned)(task.id, task.title, assignedTo, assignedTo, user?.name || 'Lead', updated.dueDate);
        res.json({
            message: `Task reassigned to ${assignedTo}.`,
            task: updated
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/stopwatch/start (Start Anti-Tamper Monitored Stopwatch Session)
router.post('/:id/stopwatch/start', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only start timers for tasks assigned to you.' });
            return;
        }
        const employeeName = req.user?.name || task.assignedTo || 'Staff Member';
        // Reuse existing open session for the same task & employee to avoid duplicate running timers
        const existingOpen = await db_1.prisma.taskTimeSession.findFirst({
            where: {
                taskId: id,
                employeeName,
                endedAt: null
            },
            orderBy: { startedAt: 'desc' }
        });
        if (existingOpen) {
            res.json({
                message: 'Resumed existing active stopwatch session.',
                sessionId: existingOpen.id,
                startedAt: existingOpen.startedAt,
                resumed: true
            });
            return;
        }
        const now = new Date();
        const session = await db_1.prisma.taskTimeSession.create({
            data: {
                taskId: id,
                employeeName,
                employeeRole: req.user?.role || null,
                startedAt: now,
                startTime: now.toISOString(),
                lastHeartbeatAt: now,
                durationSeconds: 0,
                durationMinutes: 0,
                verifiedActiveMinutes: 0,
                idleMinutes: 0,
                idleSeconds: 0,
                heartbeatCount: 1,
                isTamperFlagged: false,
                isVerified: true,
                status: 'Running',
                clientIp: req.ip || null,
                userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 200) : null,
                activityNote: `Session initialized by ${employeeName}`
            }
        });
        res.status(201).json({
            message: 'Verified stopwatch session started.',
            sessionId: session.id,
            startedAt: session.startedAt,
            resumed: false
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/stopwatch/heartbeat (Server-Validated 60s Presence & Activity Heartbeat)
router.post('/:id/stopwatch/heartbeat', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { sessionId, isTabActive, userActiveRecent, isIdle } = req.body;
        if (!sessionId) {
            res.status(400).json({ error: 'sessionId is required for presence verification.' });
            return;
        }
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only send stopwatch heartbeats for tasks assigned to you.' });
            return;
        }
        const session = await db_1.prisma.taskTimeSession.findUnique({ where: { id: sessionId } });
        if (!session || session.taskId !== id) {
            res.status(404).json({ error: 'Stopwatch session not found.' });
            return;
        }
        if (session.endedAt) {
            res.status(400).json({ error: 'Stopwatch session is already closed.' });
            return;
        }
        const now = new Date();
        const prevBeat = session.lastHeartbeatAt || session.startedAt;
        const deltaSeconds = Math.max(0, Math.round((now.getTime() - prevBeat.getTime()) / 1000));
        // Anti-tamper guard: reject rapid heartbeat replays (<10s server wall-clock delta)
        if (deltaSeconds < 10) {
            res.status(400).json({
                error: 'Heartbeat rejected: minimum 10s server interval required between heartbeats.',
                tamperBlocked: true,
                deltaSeconds
            });
            return;
        }
        // Clamp single-interval credit to <= 2 minutes (120s) to prevent wake-from-sleep / stalled dump inflation
        const stepMinutes = Math.max(1, Math.min(2, Math.round(deltaSeconds / 60)));
        const stepIdleSeconds = Math.min(120, deltaSeconds);
        const totalWallMinutes = Math.max(1, Math.ceil((now.getTime() - session.startedAt.getTime()) / 60000));
        // Working in an IDE or another browser tab (isTabActive === false) MUST NOT be treated as idle.
        // Only mark idle when explicit 120s in-app inactivity occurred (isIdle === true or userActiveRecent === false).
        const activelyWorking = isIdle !== true && userActiveRecent !== false;
        const currentTotalRecorded = session.verifiedActiveMinutes + session.idleMinutes;
        const allowedStep = Math.max(0, Math.min(stepMinutes, totalWallMinutes + 1 - currentTotalRecorded));
        const nextVerifiedActive = activelyWorking
            ? session.verifiedActiveMinutes + allowedStep
            : session.verifiedActiveMinutes;
        const nextIdleMinutes = !activelyWorking
            ? session.idleMinutes + allowedStep
            : session.idleMinutes;
        const nextIdleSeconds = !activelyWorking
            ? session.idleSeconds + stepIdleSeconds
            : session.idleSeconds;
        const updated = await db_1.prisma.taskTimeSession.update({
            where: { id: sessionId },
            data: {
                lastHeartbeatAt: now,
                heartbeatCount: session.heartbeatCount + 1,
                durationSeconds: Math.max(0, Math.round((now.getTime() - session.startedAt.getTime()) / 1000)),
                durationMinutes: totalWallMinutes,
                verifiedActiveMinutes: nextVerifiedActive,
                idleMinutes: nextIdleMinutes,
                idleSeconds: nextIdleSeconds,
                status: activelyWorking ? 'Running' : 'Idle Paused',
                isTamperFlagged: session.isTamperFlagged || deltaSeconds > 600,
                isVerified: !(session.isTamperFlagged || deltaSeconds > 600),
                activityNote: isTabActive === false
                    ? `${session.activityNote || 'Working'} (External/IDE focus verified)`
                    : session.activityNote
            }
        });
        res.json({
            success: true,
            serverDeltaSeconds: deltaSeconds,
            activelyWorking,
            verifiedActiveMinutes: updated.verifiedActiveMinutes,
            idleMinutes: updated.idleMinutes,
            isTamperFlagged: updated.isTamperFlagged
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/stopwatch/stop (Stop Stopwatch Session & Commit Server-Validated Hours)
router.post('/:id/stopwatch/stop', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { sessionId, activityNote } = req.body;
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only stop timers for tasks assigned to you.' });
            return;
        }
        if (!sessionId) {
            res.status(400).json({ error: 'sessionId is required.' });
            return;
        }
        const session = await db_1.prisma.taskTimeSession.findUnique({ where: { id: sessionId } });
        if (!session || session.taskId !== id) {
            res.status(404).json({ error: 'Session not found.' });
            return;
        }
        if (session.endedAt) {
            res.status(400).json({ error: 'Stopwatch session has already been stopped.' });
            return;
        }
        const endedAt = new Date();
        const totalSeconds = Math.max(0, Math.round((endedAt.getTime() - session.startedAt.getTime()) / 1000));
        const totalMinutes = Math.max(0, Math.round(totalSeconds / 60));
        // Tail delta since last heartbeat (cap un-heartbeated tail at 2 minutes max)
        const lastBeat = session.lastHeartbeatAt || session.startedAt;
        const tailDeltaMinutes = Math.min(2, Math.max(0, Math.round((endedAt.getTime() - lastBeat.getTime()) / 60000)));
        let verifiedActiveMins;
        if (session.heartbeatCount > 1 || session.idleMinutes > 0 || session.verifiedActiveMinutes > 0) {
            // Only credit heartbeat-verified active time + at most a 2-minute tail if currently Running
            const runningTail = session.status === 'Idle Paused' ? 0 : tailDeltaMinutes;
            verifiedActiveMins = Math.min(totalMinutes, session.verifiedActiveMinutes + runningTail);
        }
        else {
            // Short session stopped before first 60s heartbeat: bounded by actual server wall-clock up to 2 mins
            verifiedActiveMins = Math.min(totalMinutes, 2);
        }
        const hoursEarned = Math.round((verifiedActiveMins / 60) * 100) / 100;
        const updatedTask = await db_1.prisma.$transaction(async (tx) => {
            await tx.taskTimeSession.update({
                where: { id: sessionId },
                data: {
                    endedAt,
                    endTime: endedAt.toISOString(),
                    durationSeconds: totalSeconds,
                    durationMinutes: totalMinutes,
                    verifiedActiveMinutes: verifiedActiveMins,
                    status: 'Completed',
                    isVerified: !session.isTamperFlagged,
                    activityNote: activityNote || 'Completed sprint session'
                }
            });
            return await tx.task.update({
                where: { id },
                data: {
                    loggedHours: Math.round((task.loggedHours + hoursEarned) * 100) / 100
                }
            });
        });
        res.json({
            message: `Stopwatch session closed. Logged +${hoursEarned} verified hours.`,
            hoursAdded: hoursEarned,
            totalLoggedHours: updatedTask.loggedHours,
            verifiedActiveMinutes: verifiedActiveMins,
            idleMinutes: session.idleMinutes,
            totalWallMinutes: totalMinutes,
            task: updatedTask
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PUT /api/tasks/:id/log-time (Manual Fallback Time Logging)
router.put('/:id/log-time', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { hours, sessionMinutes, activityNote } = req.body;
        const numHours = Number(hours);
        if (isNaN(numHours) || numHours <= 0) {
            res.status(400).json({ error: 'Invalid hours value provided.' });
            return;
        }
        if (numHours > 12) {
            res.status(400).json({
                error: 'Exceeds maximum permitted single-session log (12 hours). Lead authorization required.'
            });
            return;
        }
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only log time for tasks assigned to you.' });
            return;
        }
        const updated = await db_1.prisma.task.update({
            where: { id },
            data: {
                loggedHours: Math.round((task.loggedHours + numHours) * 100) / 100
            }
        });
        res.json({
            message: `Logged +${numHours} hours to task.`,
            task: updated
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PUT /api/tasks/:id (General Task Updates with Status Control)
router.put('/:id', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        const user = req.user;
        const isDirectorOrManager = user?.role === 'Super Admin' ||
            user?.role === 'Director' ||
            user?.role === 'Project Manager' ||
            user?.role === 'HR Manager';
        const isAssignee = (user?.employeeId && task.assignedTo.includes(user.employeeId)) ||
            (user?.name && task.assignedTo.toLowerCase().includes(user.name.toLowerCase())) ||
            (user?.email && task.assignedTo.toLowerCase().includes(user.email.toLowerCase()));
        if (!isDirectorOrManager && !isAssignee) {
            res.status(403).json({ error: 'Access forbidden: You can only submit deliverables for tasks assigned to you.' });
            return;
        }
        if (updates.status !== undefined && !(0, taskStatus_1.isValidTaskStatusInput)(updates.status)) {
            res.status(400).json({ error: 'Invalid task status. Must be one of the canonical 9-stage Kanban statuses.' });
            return;
        }
        const normalizedNextStatus = updates.status !== undefined ? (0, taskStatus_1.normalizeTaskStatus)(updates.status) : undefined;
        // Rule: General employees cannot mark tasks as Approved or Completed without review
        if (normalizedNextStatus && (normalizedNextStatus === 'Completed' || normalizedNextStatus === 'Approved')) {
            if (!isDirectorOrManager) {
                res.status(403).json({
                    error: 'Access forbidden: Only HR, Project Managers, or Directors can approve and mark tasks as Completed.'
                });
                return;
            }
        }
        const updated = await db_1.prisma.task.update({
            where: { id },
            data: {
                title: isDirectorOrManager && updates.title !== undefined ? updates.title : task.title,
                description: isDirectorOrManager && updates.description !== undefined ? updates.description : task.description,
                status: normalizedNextStatus || (0, taskStatus_1.normalizeTaskStatus)(task.status),
                dueDate: isDirectorOrManager && updates.dueDate !== undefined ? updates.dueDate : task.dueDate,
                startDate: isDirectorOrManager && updates.startDate !== undefined ? updates.startDate : task.startDate,
                priority: isDirectorOrManager && updates.priority !== undefined ? updates.priority : task.priority,
                department: isDirectorOrManager && updates.department !== undefined ? updates.department : task.department,
                assignedTo: isDirectorOrManager && updates.assignedTo !== undefined ? updates.assignedTo : task.assignedTo,
                reviewer: isDirectorOrManager && updates.reviewer !== undefined ? updates.reviewer : task.reviewer,
                loggedHours: updates.loggedHours !== undefined ? Number(updates.loggedHours) : task.loggedHours,
                subtasksJson: updates.subtasks ? JSON.stringify(updates.subtasks) : task.subtasksJson,
                reviewNotes: updates.reviewNotes !== undefined ? updates.reviewNotes : task.reviewNotes,
                completionRemarks: updates.completionRemarks !== undefined ? updates.completionRemarks : task.completionRemarks
            }
        });
        res.json({ message: 'Task updated successfully.', task: updated });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/tasks/:id/comments
router.post('/:id/comments', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { text } = req.body;
        if (!text || !text.trim()) {
            res.status(400).json({ error: 'Comment text is required.' });
            return;
        }
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only comment on tasks assigned to you.' });
            return;
        }
        const comment = await db_1.prisma.taskComment.create({
            data: {
                taskId: id,
                author: req.user?.name || 'Team Member',
                authorAvatar: req.user?.avatar || null,
                text: text.trim()
            }
        });
        res.status(201).json({ comment });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// GET /api/tasks/:id/comments
router.get('/:id/comments', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const task = await db_1.prisma.task.findUnique({ where: { id } });
        if (!task) {
            res.status(404).json({ error: 'Task not found.' });
            return;
        }
        if (!isTaskLeadership(req.user) && !isTaskAssignee(req.user, task.assignedTo)) {
            res.status(403).json({ error: 'Access forbidden: You can only view comments on tasks assigned to you.' });
            return;
        }
        const comments = await db_1.prisma.taskComment.findMany({
            where: { taskId: id },
            orderBy: { createdAt: 'asc' }
        });
        res.json({ comments });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// DELETE /api/tasks/:id
router.delete('/:id', auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Project Manager', 'HR Manager']), async (req, res) => {
    try {
        const { id } = req.params;
        await db_1.prisma.task.delete({ where: { id } });
        res.json({ message: 'Task deleted successfully.' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
