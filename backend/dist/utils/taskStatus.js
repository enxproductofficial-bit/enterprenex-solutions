"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CANONICAL_TASK_STATUSES = void 0;
exports.isValidTaskStatusInput = isValidTaskStatusInput;
exports.normalizeTaskStatus = normalizeTaskStatus;
exports.CANONICAL_TASK_STATUSES = [
    'Backlog',
    'To Do',
    'In Progress',
    'Blocked',
    'In Review',
    'Revision Required',
    'Approved',
    'Completed',
    'Cancelled'
];
const LEGACY_STATUS_MAP = {
    backlog: 'Backlog',
    'to do': 'To Do',
    todo: 'To Do',
    assigned: 'To Do',
    accepted: 'To Do',
    'in progress': 'In Progress',
    blocked: 'Blocked',
    'on hold': 'Blocked',
    'in review': 'In Review',
    'under review': 'In Review',
    submitted: 'In Review',
    testing: 'In Review',
    'revision required': 'Revision Required',
    'changes required': 'Revision Required',
    rejected: 'Revision Required',
    approved: 'Approved',
    completed: 'Completed',
    done: 'Completed',
    cancelled: 'Cancelled'
};
function isValidTaskStatusInput(status) {
    if (typeof status !== 'string')
        return false;
    return status.trim().toLowerCase() in LEGACY_STATUS_MAP;
}
function normalizeTaskStatus(status) {
    const key = (status || '').trim().toLowerCase();
    return LEGACY_STATUS_MAP[key] || 'To Do';
}
