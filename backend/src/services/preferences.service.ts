import crypto from 'crypto';
import { prisma } from '../db';
import { JWT_SECRET } from '../middleware/auth';

export const SUPPORTED_LANGUAGES = ['en', 'hi', 'mr', 'te', 'ta', 'kn', 'bn', 'gu', 'es', 'de'] as const;
export const SUPPORTED_THEMES = ['light', 'dark'] as const;
export const SUPPORTED_DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export const SUPPORTED_TIME_FORMATS = ['12h', '24h'] as const;
export const SUPPORTED_WEEK_STARTS = ['Monday', 'Sunday'] as const;
export const SUPPORTED_FONT_SIZES = ['small', 'medium', 'large'] as const;
export const SUPPORTED_DENSITIES = ['comfortable', 'compact'] as const;

export const SUPPORTED_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney'
] as const;

export interface NotificationPrefs {
  taskAssigned: boolean;
  taskDeadline: boolean;
  taskCompleted: boolean;
  hrAnnouncements: boolean;
  attendanceReminders: boolean;
  systemUpdates: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  taskAssigned: true,
  taskDeadline: true,
  taskCompleted: true,
  hrAnnouncements: true,
  attendanceReminders: true,
  systemUpdates: true
};

export interface CompanySecurityConfig {
  enforceTwoFactorForAdmins: boolean;
  sessionTimeoutMinutes: number;
  passwordExpiryDays: number;
  auditRetentionDays: number;
  allowEmployeeThemeChange: boolean;
  allowEmployeeLanguageChange: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_COMPANY_SECURITY_CONFIG: CompanySecurityConfig = {
  enforceTwoFactorForAdmins: false,
  sessionTimeoutMinutes: 1440,
  passwordExpiryDays: 90,
  auditRetentionDays: 365,
  allowEmployeeThemeChange: true,
  allowEmployeeLanguageChange: true
};

export interface DepartmentSettingsConfig {
  department: string;
  defaultShiftStart: string;
  defaultShiftEnd: string;
  requireDailyTaskStandup: boolean;
  autoNotifyDeadlineHours: number;
  weeklyReviewDay: string;
  notes: string;
  updatedBy?: string;
  updatedAt?: string;
}

export const getDefaultDepartmentSettings = (department: string): DepartmentSettingsConfig => ({
  department: department || 'General',
  defaultShiftStart: '09:30',
  defaultShiftEnd: '18:30',
  requireDailyTaskStandup: true,
  autoNotifyDeadlineHours: 24,
  weeklyReviewDay: 'Friday',
  notes: ''
});

// ── AES-256-GCM Secret Encryption (Never exposes raw TOTP seeds) ──
const getEncryptionKey = (): Buffer => {
  return crypto.createHash('sha256').update(`ewms-2fa-key::${JWT_SECRET}`).digest();
};

export const encryptSecret = (plainText: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

export const decryptSecret = (cipherPayload?: string | null): string | null => {
  if (!cipherPayload) return null;
  try {
    const [ivHex, tagHex, dataHex] = cipherPayload.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
};

// ── RFC 6238 TOTP Implementation (HMAC-SHA1, Base32, 30s period) ──
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const generateBase32Secret = (byteLength = 20): string => {
  const bytes = crypto.randomBytes(byteLength);
  let bits = '';
  for (const byte of bytes) {
    bits += byte.toString(2).padStart(8, '0');
  }
  let output = '';
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, '0');
    output += BASE32_ALPHABET[parseInt(chunk, 2)];
  }
  return output;
};

const base32ToBuffer = (base32: string): Buffer => {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx !== -1) {
      bits += idx.toString(2).padStart(5, '0');
    }
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
};

export const generateTotpAtCounter = (secretBase32: string, counter: number): string => {
  const key = base32ToBuffer(secretBase32);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(code % 1_000_000).padStart(6, '0');
};

export const verifyTotpCode = (secretBase32: string, code: string, windowSteps = 1): boolean => {
  const cleanCode = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const candidate = generateTotpAtCounter(secretBase32, currentStep + delta);
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(cleanCode))) {
      return true;
    }
  }
  return false;
};

export const buildOtpAuthUri = (email: string, secretBase32: string): string => {
  const issuer = encodeURIComponent('Enterprenex EWMS');
  const label = encodeURIComponent(`Enterprenex EWMS:${email}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
};

export const hashBackupCode = (code: string): string => {
  return crypto
    .createHmac('sha256', getEncryptionKey())
    .update(code.trim().toUpperCase())
    .digest('hex');
};

export const generateBackupCodes = (count = 8): { plainCodes: string[]; hashes: string[] } => {
  const plainCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const code = `${part1}-${part2}`;
    plainCodes.push(code);
    hashes.push(hashBackupCode(code));
  }
  return { plainCodes, hashes };
};

export const parseDeviceLabel = (userAgent?: string | null): string => {
  const ua = String(userAgent || '');
  if (!ua) return 'Unknown Client';

  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Google Chrome';
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Apple Safari';
  else if (ua.includes('node') || ua.includes('undici') || ua.includes('axios')) browser = 'API Client';

  let os = 'Desktop';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS X') || ua.includes('Macintosh')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `${browser} on ${os}`;
};

export const safeParseNotificationPrefs = (raw?: string | null): NotificationPrefs => {
  if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
  try {
    const parsed = JSON.parse(raw);
    return {
      taskAssigned: typeof parsed.taskAssigned === 'boolean' ? parsed.taskAssigned : true,
      taskDeadline: typeof parsed.taskDeadline === 'boolean' ? parsed.taskDeadline : true,
      taskCompleted: typeof parsed.taskCompleted === 'boolean' ? parsed.taskCompleted : true,
      hrAnnouncements: typeof parsed.hrAnnouncements === 'boolean' ? parsed.hrAnnouncements : true,
      attendanceReminders: typeof parsed.attendanceReminders === 'boolean' ? parsed.attendanceReminders : true,
      systemUpdates: typeof parsed.systemUpdates === 'boolean' ? parsed.systemUpdates : true
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
};

export const sanitizePreferenceRecord = (pref: any) => {
  let backupCodesRemaining = 0;
  try {
    if (pref.twoFactorBackupHashesJson) {
      const parsed = JSON.parse(pref.twoFactorBackupHashesJson);
      if (Array.isArray(parsed)) backupCodesRemaining = parsed.length;
    }
  } catch {
    backupCodesRemaining = 0;
  }

  return {
    language: pref.language || 'en',
    theme: pref.theme === 'dark' ? 'dark' : 'light',
    timezone: pref.timezone || 'Asia/Kolkata',
    dateFormat: pref.dateFormat || 'DD/MM/YYYY',
    timeFormat: pref.timeFormat === '24h' ? '24h' : '12h',
    weekStart: pref.weekStart === 'Sunday' ? 'Sunday' : 'Monday',
    notifications: safeParseNotificationPrefs(pref.notificationsJson),
    fontSize: pref.fontSize || 'medium',
    reducedMotion: Boolean(pref.reducedMotion),
    highContrast: Boolean(pref.highContrast),
    density: pref.density === 'compact' ? 'compact' : 'comfortable',
    twoFactorEnabled: Boolean(pref.twoFactorEnabled),
    backupCodesRemaining,
    updatedAt: pref.updatedAt
  };
};

export const getOrCreateUserPreference = async (userId: string) => {
  const existing = await prisma.userPreference.findUnique({ where: { userId } });
  if (existing) return existing;
  try {
    return await prisma.userPreference.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
        language: 'en',
        theme: 'light',
        timezone: 'Asia/Kolkata',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        weekStart: 'Monday',
        notificationsJson: JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
        fontSize: 'medium',
        reducedMotion: false,
        highContrast: false,
        density: 'comfortable'
      }
    });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return prisma.userPreference.findUniqueOrThrow({ where: { userId } });
    }
    throw err;
  }
};

export const mapNotificationTypeToPrefKey = (notifType: string): keyof NotificationPrefs => {
  const t = String(notifType || '').toUpperCase();
  if (t.includes('DEADLINE') || t.includes('REMINDER_TASK')) return 'taskDeadline';
  if (t.includes('TASK_APPROVED') || t.includes('TASK_SUBMITTED') || t.includes('TASK_COMPLETED')) return 'taskCompleted';
  if (t.includes('TASK_')) return 'taskAssigned';
  if (t.includes('ATTENDANCE') || t.includes('PUNCH')) return 'attendanceReminders';
  if (
    t.includes('ANNOUNCEMENT') ||
    t.includes('HR') ||
    t.includes('LEAVE') ||
    t.includes('OFFER') ||
    t.includes('EMPLOYEE') ||
    t.includes('PAYROLL')
  ) {
    return 'hrAnnouncements';
  }
  return 'systemUpdates';
};

// ── Default Company Policies (Seeded idempotently without overwriting edits) ──
export const DEFAULT_COMPANY_POLICIES = [
  {
    slug: 'employee-handbook',
    title: 'Employee Handbook',
    category: 'General & Onboarding',
    summary:
      'Core guide covering Enterprenex Solutions Pvt. Ltd. mission, workplace structure, probation, escalation channels, and employee rights.',
    content: [
      '1. Welcome to Enterprenex Solutions Pvt. Ltd. (CIN: U62011MR2026OPC484011). This handbook establishes standard operational expectations for all full-time staff, probationers, and interns.',
      '2. Organizational Reporting: Every team member reports to their designated Project Lead or Department Head, with HR Administration and the Managing Director overseeing statutory compliance and approvals.',
      '3. Workspace Usage: All official assignments, time tracking, attendance, leave requests, and document submissions must be recorded accurately inside the EWMS Portal.',
      '4. Confidentiality & IP: All software source code, architectures, client documentation, and internal records developed during engagement remain the exclusive intellectual property of Enterprenex Solutions Pvt. Ltd.'
    ].join('\n\n'),
    version: '2026.1'
  },
  {
    slug: 'working-hours',
    title: 'Working Hours Policy',
    category: 'Workforce Operations',
    summary:
      'Standard business shift timings (09:30 AM – 06:30 PM IST), internship hours, break allocations, and core collaboration windows.',
    content: [
      '1. Standard Working Hours: Core corporate operating hours are 09:30 AM to 06:30 PM IST (Monday through Saturday, excluding declared company holidays and alternate Saturdays where applicable).',
      '2. Intern Shift Hours: Interns follow the 4 to 6 hours/day schedule specified in their signed Offer Letter, coordinated directly with their Reporting Manager.',
      '3. Break Allocation: Full-time staff receive a 45-minute lunch break and two short wellness breaks during standard shift hours.',
      '4. Server-Validated Time Tracking: Active task timers require periodic presence verification and automatically pause after prolonged inactivity while respecting external IDE or research workflows.'
    ].join('\n\n'),
    version: '2026.1'
  },
  {
    slug: 'attendance',
    title: 'Attendance Policy',
    category: 'Workforce Operations',
    summary:
      'Mandatory single daily punch-in/punch-out rules, IST timestamp enforcement, late-mark thresholds, and half-day criteria.',
    content: [
      '1. Daily Punch-In & Punch-Out: All staff must record one Check-In upon starting work and one Check-Out upon completing their shift via the EWMS Portal (server-validated in Asia/Kolkata IST). Duplicate punches within the same shift day are prevented.',
      '2. Punctuality & Late Marks: Check-ins recorded after 09:30 AM IST (15-minute grace window up to 09:45 AM for approved exceptions) are flagged as Late.',
      '3. Minimum Daily Hours: 8+ hours constitutes Full Present; 4.0 to 5.0 hours constitutes Half-Day; fewer than 4.0 hours without approved leave requires HR regularization.',
      '4. Regularization: Missed punches due to technical outages must be submitted for Manager/HR approval within 48 hours.'
    ].join('\n\n'),
    version: '2026.1'
  },
  {
    slug: 'leave',
    title: 'Leave Policy',
    category: 'HR & Benefits',
    summary:
      'Annual Casual Leave (12), Medical/Sick Leave (8), Earned Leave (15) entitlements, prior notice rules, and approval hierarchy.',
    content: [
      '1. Annual Entitlements (Confirmed Staff): 12 Casual Leaves (CL), 8 Sick/Medical Leaves (SL), and 15 Earned/Privilege Leaves (EL) per calendar year credited pro-rata.',
      '2. Notice Period: Planned Casual or Earned Leave exceeding 2 days should be applied in EWMS at least 5 working days in advance. Emergency Sick Leave must be intimated before 10:00 AM IST.',
      '3. Approval Workflow: Leave requests are reviewed by the reporting Department Head / Project Manager and ratified by HR.',
      '4. Unapproved Absence: Absence exceeding 3 consecutive business days without portal application or communication is treated as unauthorized leave.'
    ].join('\n\n'),
    version: '2026.1'
  },
  {
    slug: 'code-of-conduct',
    title: 'Code of Conduct',
    category: 'Corporate Governance',
    summary:
      'Professional ethics, zero-tolerance anti-harassment (POSH), conflict of interest disclosure, and client communication standards.',
    content: [
      '1. Professional Integrity: Team members must communicate respectfully, honor sprint commitments, and refrain from misrepresentation of work hours or deliverables.',
      '2. Anti-Harassment & Inclusion (POSH): Enterprenex enforces zero tolerance toward workplace harassment, discrimination, or bullying. Confidential complaints can be escalated directly to HR or the Managing Director.',
      '3. Conflict of Interest: Full-time employees may not engage in competing external freelance or consulting engagements without written authorization from Management.',
      '4. Brand & Public Representation: Only authorized Marketing, HR, or Executive representatives may issue public statements on behalf of the company.'
    ].join('\n\n'),
    version: '2026.1'
  },
  {
    slug: 'it-security',
    title: 'IT and Security Policy',
    category: 'Information Security',
    summary:
      'Mandatory password hygiene, Two-Factor Authentication (2FA), DPDP Act 2023 compliance, session hygiene, and endpoint encryption.',
    content: [
      '1. Account & Password Hygiene: Passwords must be at least 8 characters with uppercase, lowercase, and numbers/symbols. Never reuse personal passwords or share login credentials.',
      '2. Two-Factor Authentication (2FA): Staff are strongly encouraged (and Executives/Managers required where enforced) to activate TOTP 2FA in EWMS Account & Security settings.',
      '3. Session & Device Safety: Always lock unattended workstations, avoid public untrusted Wi-Fi without VPN, and revoke unknown active sessions immediately from Account & Security.',
      '4. DPDP Act 2023 Compliance: Employee KYC details (PAN/Aadhaar/Bank records) and client datasets must never be downloaded to unencrypted personal storage or transmitted over unapproved channels.'
    ].join('\n\n'),
    version: '2026.1'
  }
];

export const ensureDefaultCompanyPolicies = async () => {
  const existing = await prisma.companyPolicy.findMany({
    select: { slug: true }
  });
  const existingSlugs = new Set(existing.map(p => p.slug));
  const missing = DEFAULT_COMPANY_POLICIES.filter(p => !existingSlugs.has(p.slug));
  if (missing.length > 0) {
    await prisma.companyPolicy.createMany({
      data: missing.map(p => ({
        slug: p.slug,
        title: p.title,
        category: p.category,
        summary: p.summary,
        content: p.content,
        version: p.version,
        updatedBy: 'Corporate Governance System',
        updatedByRole: 'Super Admin'
      })),
      skipDuplicates: true
    });
  }
};
