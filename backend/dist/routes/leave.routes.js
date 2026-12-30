"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeLeaveType = normalizeLeaveType;
exports.calculateLeaveDays = calculateLeaveDays;
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_1 = require("../middleware/security");
const notification_service_1 = require("../services/notification.service");
const router = (0, express_1.Router)();
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// Normalize frontend/backend leave labels into schema LeaveBalance fields
function normalizeLeaveType(type) {
    const t = (type || '').trim();
    if (t === 'Paid Leave' || t === 'Earned Leave' || t === 'Annual Leave')
        return 'Earned Leave';
    if (t === 'Unpaid' || t === 'Unpaid Leave' || t === 'LWP')
        return 'Unpaid Leave';
    if (t === 'Casual Leave' || t === 'Sick Leave' || t === 'Emergency Leave')
        return t;
    return 'Casual Leave';
}
// Helper: Calculate number of days between two YYYY-MM-DD dates inclusive (supports 0.5 day half-day toggle)
function calculateLeaveDays(start, end, isHalfDay = false) {
    if (!VALID_DATE_RE.test(start) || !VALID_DATE_RE.test(end))
        return 0;
    const s = new Date(`${start}T00:00:00Z`);
    const e = new Date(`${end}T00:00:00Z`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e.getTime() < s.getTime())
        return 0;
    const days = Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (isHalfDay && days === 1)
        return 0.5;
    return days;
}
async function submitLeaveApplication(req, res) {
    const { type, startDate, endDate, reason, documentUrl, isHalfDay } = req.body;
    const empId = req.user?.employeeId || req.user?.id || 'unknown';
    const empName = req.user?.name || 'Staff Member';
    const docCheck = (0, security_1.validateSafeDocumentUrl)(documentUrl);
    if (!docCheck.valid) {
        res.status(400).json({ error: docCheck.reason || 'Invalid leave supporting document URL.' });
        return;
    }
    if (!startDate || !endDate || !reason || !String(reason).trim()) {
        res.status(400).json({ error: 'Start date, end date, and reason are required.' });
        return;
    }
    if (!VALID_DATE_RE.test(startDate) || !VALID_DATE_RE.test(endDate)) {
        res.status(400).json({ error: 'Dates must be in YYYY-MM-DD format.' });
        return;
    }
    if (startDate > endDate) {
        res.status(400).json({ error: 'Start date cannot be after end date.' });
        return;
    }
    const halfDayFlag = Boolean(isHalfDay) || /\[Half Day/i.test(String(reason));
    const leaveDays = calculateLeaveDays(startDate, endDate, halfDayFlag);
    if (leaveDays <= 0) {
        res.status(400).json({ error: 'Leave duration must be at least 0.5 days.' });
        return;
    }
    const lookupIds = Array.from(new Set([req.user?.employeeId, req.user?.id].filter(Boolean)));
    const overlapping = await db_1.prisma.leaveRequest.findFirst({
        where: {
            status: { in: ['Pending', 'Approved'] },
            startDate: { lte: endDate },
            endDate: { gte: startDate },
            OR: [
                ...(lookupIds.length > 0 ? [{ employeeId: { in: lookupIds } }] : []),
                { employeeName: { equals: empName, mode: 'insensitive' } }
            ]
        }
    });
    if (overlapping) {
        res.status(400).json({
            error: `Overlapping leave request detected between ${overlapping.startDate} and ${overlapping.endDate} (${overlapping.status}).`
        });
        return;
    }
    const normalizedType = normalizeLeaveType(type);
    const newLeave = await db_1.prisma.leaveRequest.create({
        data: {
            employeeId: empId,
            employeeName: empName,
            type: normalizedType,
            startDate,
            endDate,
            leaveDays,
            reason: String(reason).trim(),
            documentUrl: documentUrl || null,
            status: 'Pending'
        }
    });
    await (0, notification_service_1.emitNotification)({
        type: 'LEAVE_SUBMITTED',
        title: 'New Leave Application',
        message: `${empName} applied for ${leaveDays} day(s) of ${normalizedType} (${startDate} to ${endDate}).`,
        recipientRole: 'Super Admin',
        actionUrl: '/admin/team'
    });
    res.status(201).json({
        message: 'Leave application submitted successfully for review.',
        leave: newLeave
    });
}
async function processLeaveReview(req, res, id, status, remarks, directorApprovalStatus) {
    if (!['Approved', 'Rejected'].includes(status)) {
        res.status(400).json({ error: 'Status must be either Approved or Rejected.' });
        return;
    }
    const existing = await db_1.prisma.leaveRequest.findUnique({ where: { id } });
    if (!existing) {
        res.status(404).json({ error: 'Leave request not found.' });
        return;
    }
    if (existing.status !== 'Pending') {
        res.status(400).json({
            error: `Leave request has already been finalized (${existing.status}) and cannot be modified again.`
        });
        return;
    }
    const normalizedType = normalizeLeaveType(existing.type);
    const updated = await db_1.prisma.$transaction(async (tx) => {
        const leave = await tx.leaveRequest.update({
            where: { id },
            data: {
                status,
                rejectionReason: status === 'Rejected' ? (remarks || null) : null,
                directorApprovalStatus: directorApprovalStatus || status,
                approvedBy: req.user?.name || 'Managing Director'
            }
        });
        if (status === 'Approved') {
            const balance = await tx.leaveBalance.findFirst({
                where: {
                    OR: [
                        ...(existing.employeeId ? [{ employeeId: existing.employeeId }] : []),
                        { employeeName: existing.employeeName }
                    ]
                }
            });
            if (balance) {
                const days = existing.leaveDays;
                const updateData = {};
                if (normalizedType === 'Casual Leave')
                    updateData.casualLeave = Math.max(0, balance.casualLeave - days);
                else if (normalizedType === 'Sick Leave')
                    updateData.sickLeave = Math.max(0, balance.sickLeave - days);
                else if (normalizedType === 'Earned Leave')
                    updateData.earnedLeave = Math.max(0, balance.earnedLeave - days);
                else if (normalizedType === 'Emergency Leave')
                    updateData.emergencyLeave = Math.max(0, balance.emergencyLeave - days);
                else if (normalizedType === 'Unpaid Leave')
                    updateData.unpaidLeave = balance.unpaidLeave + days;
                await tx.leaveBalance.update({
                    where: { id: balance.id },
                    data: updateData
                });
            }
        }
        return leave;
    });
    await (0, notification_service_1.emitNotification)({
        type: 'LEAVE_STATUS_UPDATED',
        title: `Leave Application ${status}`,
        message: `Your leave request for ${existing.startDate} to ${existing.endDate} has been ${status.toLowerCase()} by ${req.user?.name || 'Management'}.${remarks ? ` Remarks: ${remarks}` : ''}`,
        recipientRole: 'Team Member',
        recipientEmployeeId: existing.employeeId || undefined,
        actionUrl: '/admin/team'
    });
    res.json({
        message: `Leave application marked as ${status}.`,
        leave: updated
    });
}
// GET /api/v1/leaves (List leave requests)
router.get('/', auth_1.authenticateToken, async (req, res) => {
    try {
        const isDirectorOrHr = (0, auth_1.isDirectorUser)(req.user) || (0, auth_1.isHrUser)(req.user) || (0, auth_1.isManagerUser)(req.user);
        const { status, type } = req.query;
        const where = {};
        if (!isDirectorOrHr) {
            where.OR = [
                ...(req.user?.employeeId ? [{ employeeId: req.user.employeeId }] : []),
                ...(req.user?.id ? [{ employeeId: req.user.id }] : []),
                ...(req.user?.name ? [{ employeeName: { equals: req.user.name, mode: 'insensitive' } }] : [])
            ];
        }
        if (status)
            where.status = status;
        if (type)
            where.type = normalizeLeaveType(type);
        const leaves = await db_1.prisma.leaveRequest.findMany({
            where,
            orderBy: { createdAt: 'desc' }
        });
        res.json({ leaves });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// GET /api/v1/leaves/balance (Fetch current employee leave balances)
router.get('/balance', auth_1.authenticateToken, async (req, res) => {
    try {
        const empId = req.user?.employeeId || req.user?.id || 'unknown';
        const empName = req.user?.name || 'Staff Member';
        let balance = await db_1.prisma.leaveBalance.findFirst({
            where: {
                OR: [
                    { employeeId: empId },
                    ...(req.user?.id ? [{ employeeId: req.user.id }] : []),
                    { employeeName: empName }
                ]
            }
        });
        if (!balance) {
            balance = await db_1.prisma.leaveBalance.create({
                data: {
                    employeeId: empId,
                    employeeName: empName,
                    casualLeave: 12,
                    sickLeave: 10,
                    earnedLeave: 15,
                    emergencyLeave: 5,
                    unpaidLeave: 0
                }
            });
        }
        res.json({ balance });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/leaves/apply (Employee submits leave application)
router.post('/apply', auth_1.authenticateToken, async (req, res) => {
    try {
        await submitLeaveApplication(req, res);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Backward-compatible POST / (uses identical validation, overlap detection & IST rules)
router.post('/', auth_1.authenticateToken, async (req, res) => {
    try {
        await submitLeaveApplication(req, res);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PATCH /api/v1/leaves/:id/review (Approve or Reject by HR, Manager, or Director)
router.patch('/:id/review', auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Project Manager', 'HR Manager']), async (req, res) => {
    try {
        const { id } = req.params;
        const { status, remarks, directorApprovalStatus } = req.body;
        await processLeaveReview(req, res, id, status, remarks, directorApprovalStatus);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/leaves/:id/cancel (Applicant cancels pending leave)
router.post('/:id/cancel', auth_1.authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await db_1.prisma.leaveRequest.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ error: 'Leave application not found.' });
            return;
        }
        const isDirectorOrHr = (0, auth_1.isDirectorUser)(req.user) || (0, auth_1.isHrUser)(req.user);
        const isOwner = (req.user?.employeeId && existing.employeeId === req.user.employeeId) ||
            (req.user?.id && existing.employeeId === req.user.id) ||
            (req.user?.name && existing.employeeName.toLowerCase() === req.user.name.toLowerCase());
        if (!isDirectorOrHr && !isOwner) {
            res.status(403).json({ error: 'Access denied: You can only cancel your own leave requests.' });
            return;
        }
        if (existing.status !== 'Pending') {
            res.status(400).json({ error: `Only pending leave applications can be cancelled. Current status is ${existing.status}.` });
            return;
        }
        const updated = await db_1.prisma.leaveRequest.update({
            where: { id },
            data: { status: 'Cancelled' }
        });
        res.json({
            message: 'Leave application cancelled successfully.',
            leave: updated
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// Backward-compatible PUT /:id/status (enforces atomic balance deduction & review lock)
router.put('/:id/status', auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Project Manager', 'HR Manager']), async (req, res) => {
    try {
        const { id } = req.params;
        const { status, remarks } = req.body;
        await processLeaveReview(req, res, id, status, remarks);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
