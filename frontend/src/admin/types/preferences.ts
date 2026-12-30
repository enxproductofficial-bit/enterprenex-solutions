import type { PortalDateFormat, PortalTimeFormat, PortalWeekStart } from '../utils/istTime';
import type { Language } from '../i18n/types';

export interface NotificationPrefs {
  taskAssigned: boolean;
  taskDeadline: boolean;
  taskCompleted: boolean;
  hrAnnouncements: boolean;
  attendanceReminders: boolean;
  systemUpdates: boolean;
}

export interface PortalPreferences {
  language: Language;
  theme: 'light' | 'dark';
  timezone: string;
  dateFormat: PortalDateFormat;
  timeFormat: PortalTimeFormat;
  weekStart: PortalWeekStart;
  notifications: NotificationPrefs;
  fontSize: 'small' | 'medium' | 'large';
  reducedMotion: boolean;
  highContrast: boolean;
  density: 'comfortable' | 'compact';
  twoFactorEnabled: boolean;
  backupCodesRemaining: number;
}

export const DEFAULT_PORTAL_PREFERENCES: PortalPreferences = {
  language: 'en',
  theme: 'light',
  timezone: 'Asia/Kolkata',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  weekStart: 'Monday',
  notifications: {
    taskAssigned: true,
    taskDeadline: true,
    taskCompleted: true,
    hrAnnouncements: true,
    attendanceReminders: true,
    systemUpdates: true
  },
  fontSize: 'medium',
  reducedMotion: false,
  highContrast: false,
  density: 'comfortable',
  twoFactorEnabled: false,
  backupCodesRemaining: 0
};

export interface SessionInfoData {
  name: string;
  employeeId: string;
  email: string;
  role: string;
  department: string;
  lastLogin: string | null;
  timezone: string;
  currentSessionJti: string | null;
  permissionsSummary: {
    scopeLevel: string;
    canEditCompanySecurity: boolean;
    canEditCompanyPolicies: boolean;
    canViewHrComplianceOverview: boolean;
    canEditDepartmentSettings: boolean;
    scopes: string[];
  };
}
