export const CANONICAL_TASK_STATUSES = [
  'Backlog',
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Revision Required',
  'Approved',
  'Completed',
  'Cancelled'
] as const;

export type CanonicalTaskStatus = (typeof CANONICAL_TASK_STATUSES)[number];

const LEGACY_STATUS_MAP: Record<string, CanonicalTaskStatus> = {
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

export function isValidTaskStatusInput(status: unknown): status is string {
  if (typeof status !== 'string') return false;
  return status.trim().toLowerCase() in LEGACY_STATUS_MAP;
}

export function normalizeTaskStatus(status?: string | null): CanonicalTaskStatus {
  const key = (status || '').trim().toLowerCase();
  return LEGACY_STATUS_MAP[key] || 'To Do';
}
