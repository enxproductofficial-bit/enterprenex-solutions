import React, { useState, useEffect, useRef } from 'react';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { useLanguage } from '../i18n/useLanguage';
import { usePreferences } from '../context/usePreferences';
import { useAdmin } from '../context/useAdmin';
import {
  formatPortalDate,
  formatPortalDateTime,
  formatPortalTime,
  type PortalDateFormat,
  type PortalTimeFormat,
  type PortalWeekStart
} from '../utils/istTime';
import { PortalSettingsSecurityTab } from './PortalSettingsSecurityTab';
import { PortalSettingsPoliciesTab, PortalSettingsGovernanceTab } from './PortalSettingsPoliciesTab';
import {
  Settings,
  X,
  Globe,
  Sun,
  Moon,
  Clock,
  Bell,
  ShieldCheck,
  Eye,
  UserCheck,
  BookOpen,
  Sliders,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface PortalSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingsTabId = 'general' | 'notifications' | 'security' | 'session' | 'policies' | 'governance';

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata — IST (UTC+05:30)' },
  { value: 'UTC', label: 'UTC — Coordinated Universal Time' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai — GST (UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore — SGT (UTC+08:00)' },
  { value: 'Europe/London', label: 'Europe/London — GMT/BST' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin — CET/CEST' },
  { value: 'America/New_York', label: 'America/New_York — EST/EDT' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles — PST/PDT' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo — JST (UTC+09:00)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney — AEST/AEDT' }
];

export const PortalSettingsModal: React.FC<PortalSettingsModalProps> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const { currentUser } = useAdmin();
  const { preferences, sessionInfo, roleAccess, saving, updatePreferences, refreshSettings } = usePreferences();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setBanner(null);
      void refreshSettings();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, refreshSettings]);

  if (!isOpen) return null;

  const canViewGovernanceTab = roleAccess.isDirector || roleAccess.isHr || roleAccess.isManager;

  const tabs: Array<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'general', label: t('settings.tabGeneral', 'General & Display'), icon: Sliders },
    { id: 'notifications', label: t('settings.tabNotifications', 'Notifications'), icon: Bell },
    { id: 'security', label: t('settings.tabSecurity', 'Account & Security'), icon: ShieldCheck },
    { id: 'session', label: t('settings.tabSession', 'Session Info'), icon: UserCheck },
    { id: 'policies', label: t('settings.tabPolicies', 'Company Policies'), icon: BookOpen },
    ...(canViewGovernanceTab ? [{ id: 'governance' as SettingsTabId, label: t('settings.tabRoleAdmin', 'Role Governance'), icon: Settings }] : [])
  ];

  const handleSaveUpdate = async (updates: Parameters<typeof updatePreferences>[0], successText: string) => {
    setBanner(null);
    try {
      await updatePreferences(updates);
      setBanner({ type: 'success', text: successText });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save preference.' });
    }
  };

  const notifItems: Array<{ key: keyof typeof preferences.notifications; title: string; desc: string }> = [
    { key: 'taskAssigned', title: 'Task Assignment Notifications', desc: 'Alert when new sprint deliverables are assigned to you' },
    { key: 'taskDeadline', title: 'Task Deadline Reminders', desc: 'Reminders ahead of due dates and review milestones' },
    { key: 'taskCompleted', title: 'Task Completion Notifications', desc: 'Updates when tasks are submitted, approved, or flagged for revision' },
    { key: 'hrAnnouncements', title: 'HR Announcements & Notices', desc: 'Company circulars, leave approvals, and offer letter events' },
    { key: 'attendanceReminders', title: 'Attendance Reminders', desc: 'Shift check-in and check-out reminders in your portal timezone' },
    { key: 'systemUpdates', title: 'System & Security Updates', desc: 'Account alerts, scheduled maintenance, and platform updates' }
  ];

  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div
        className="adm-modal"
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '920px',
          width: '94%',
          background: 'var(--adm-surface)',
          borderRadius: '14px',
          border: '1px solid var(--adm-border)',
          boxShadow: '0 22px 55px rgba(0,0,0,0.34)',
          overflow: 'hidden',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1rem 1.35rem',
            borderBottom: '1px solid var(--adm-border)',
            background: 'var(--adm-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ padding: '7px', borderRadius: '8px', background: 'rgba(36, 104, 192, 0.12)', color: '#2468C0', display: 'flex' }}>
              <Settings size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>{t('settings.title', 'Portal Settings & Preferences')}</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-dim)' }}>
                {t('settings.subtitle', 'Customize language, theme, regional formats, notifications, security & governance policies')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings Modal"
            style={{
              background: 'var(--adm-surface-hover)',
              border: '1px solid var(--adm-border)',
              color: 'var(--adm-text-dim)',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '8px',
              display: 'flex'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Shell: Navigation Sidebar + Content Panel */}
        <div className="ewms-settings-shell">
          <nav className="ewms-settings-nav" aria-label="Settings Categories">
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setActiveTab(tab.id); setBanner(null); }}
                  className={`ewms-settings-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                >
                  <Icon size={16} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="ewms-settings-panel">
            {banner && (
              <div
                style={{
                  padding: '0.7rem 0.95rem',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.82rem',
                  background: banner.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.12)',
                  color: banner.type === 'success' ? '#047857' : '#dc2626',
                  border: `1px solid ${banner.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(220, 38, 38, 0.35)'}`
                }}
              >
                {banner.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{banner.text}</span>
              </div>
            )}

            {/* ── TAB 1: GENERAL, LANGUAGE, THEME, REGIONAL & ACCESSIBILITY ── */}
            {activeTab === 'general' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* System Language (All 10 Options Preserved) */}
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.6rem', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <Globe size={15} color="#2468C0" />
                    <span>{t('settings.systemLanguage', 'System Language')}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '0.5rem' }}>
                    {SUPPORTED_LANGUAGES.map(lang => {
                      const active = preferences.language === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => void handleSaveUpdate({ language: lang.code }, `System language updated to ${lang.label}.`)}
                          style={{
                            padding: '0.6rem 0.85rem',
                            borderRadius: '8px',
                            border: active ? '2px solid #2468C0' : '1px solid var(--adm-border)',
                            background: active ? 'rgba(36, 104, 192, 0.12)' : 'transparent',
                            color: active ? '#2468C0' : 'var(--adm-text)',
                            fontWeight: active ? 700 : 500,
                            fontSize: '0.82rem',
                            textAlign: 'left',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <span>{lang.nativeLabel}</span>
                          {active && <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#2468C0' }} />}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Theme Appearance */}
                <section>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.6rem', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {preferences.theme === 'light' ? <Sun size={15} color="#2468C0" /> : <Moon size={15} color="#60A5FA" />}
                    <span>{t('settings.themeAppearance', 'Theme Appearance')}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
                    <button
                      type="button"
                      onClick={() => void handleSaveUpdate({ theme: 'light' }, 'Switched to Light Clean Minimalism.')}
                      style={{
                        padding: '0.75rem 0.9rem',
                        borderRadius: '8px',
                        border: preferences.theme === 'light' ? '2px solid #2468C0' : '1px solid var(--adm-border)',
                        background: preferences.theme === 'light' ? 'rgba(36, 104, 192, 0.10)' : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        textAlign: 'left',
                        color: 'var(--adm-text)'
                      }}
                    >
                      <Sun size={17} color="#f59e0b" />
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>Light Clean Minimalism</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>High-clarity daylight enterprise workspace</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveUpdate({ theme: 'dark' }, 'Switched to Dark Enterprise Mode.')}
                      style={{
                        padding: '0.75rem 0.9rem',
                        borderRadius: '8px',
                        border: preferences.theme === 'dark' ? '2px solid #2468C0' : '1px solid var(--adm-border)',
                        background: preferences.theme === 'dark' ? 'rgba(36, 104, 192, 0.14)' : 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        textAlign: 'left',
                        color: 'var(--adm-text)'
                      }}
                    >
                      <Moon size={17} color="#60a5fa" />
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>Dark Enterprise Mode</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Reduced glare slate theme across portal</div>
                      </div>
                    </button>
                  </div>
                </section>

                {/* Regional Preferences */}
                <section className="adm-card" style={{ padding: '1rem 1.1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.75rem', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <Clock size={15} color="#2468C0" />
                    <span>{t('settings.regional', 'Regional Preferences')}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>Timezone</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.timezone}
                        onChange={e => void handleSaveUpdate({ timezone: e.target.value }, `Timezone updated to ${e.target.value}.`)}
                      >
                        {TIMEZONE_OPTIONS.map(tz => (
                          <option key={tz.value} value={tz.value}>{tz.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>Date Format</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.dateFormat}
                        onChange={e => void handleSaveUpdate({ dateFormat: e.target.value as PortalDateFormat }, `Date format set to ${e.target.value}.`)}
                      >
                        <option value="DD/MM/YYYY">DD/MM/YYYY (30/12/2026)</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY (12/30/2026)</option>
                        <option value="YYYY-MM-DD">YYYY-MM-DD (2026-12-30)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>Time Format</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.timeFormat}
                        onChange={e => void handleSaveUpdate({ timeFormat: e.target.value as PortalTimeFormat }, `Time format set to ${e.target.value === '24h' ? '24-hour' : '12-hour'}.`)}
                      >
                        <option value="12h">12-hour (02:30 PM)</option>
                        <option value="24h">24-hour (14:30)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>First Day of Week</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.weekStart}
                        onChange={e => void handleSaveUpdate({ weekStart: e.target.value as PortalWeekStart }, `First day of week set to ${e.target.value}.`)}
                      >
                        <option value="Monday">Monday</option>
                        <option value="Sunday">Sunday</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ marginTop: '0.65rem', fontSize: '0.76rem', color: 'var(--adm-text-dim)' }}>
                    Live Preview: <strong>{formatPortalDate(new Date(), preferences)}</strong> &bull; <strong>{formatPortalTime(new Date(), false, preferences)}</strong> ({preferences.timezone})
                  </div>
                </section>

                {/* Accessibility Preferences */}
                <section className="adm-card" style={{ padding: '1rem 1.1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '0.75rem', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <Eye size={15} color="#2468C0" />
                    <span>{t('settings.accessibility', 'Accessibility Preferences')}</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>Font Size</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.fontSize}
                        onChange={e => void handleSaveUpdate({ fontSize: e.target.value as 'small' | 'medium' | 'large' }, `Font size set to ${e.target.value}.`)}
                      >
                        <option value="small">Small (Compact 13px)</option>
                        <option value="medium">Medium (Default 15px)</option>
                        <option value="large">Large (Readable 17px)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '4px' }}>Interface Density</label>
                      <select
                        className="adm-select"
                        style={{ width: '100%', padding: '0.48rem 0.65rem' }}
                        value={preferences.density}
                        onChange={e => void handleSaveUpdate({ density: e.target.value as 'comfortable' | 'compact' }, `Interface density set to ${e.target.value}.`)}
                      >
                        <option value="comfortable">Comfortable</option>
                        <option value="compact">Compact</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', fontSize: '0.82rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={preferences.reducedMotion}
                        onChange={e => void handleSaveUpdate({ reducedMotion: e.target.checked }, `Reduced motion ${e.target.checked ? 'enabled' : 'disabled'}.`)}
                      />
                      <span>Reduced Motion (Disable transitions/animations)</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={preferences.highContrast}
                        onChange={e => void handleSaveUpdate({ highContrast: e.target.checked }, `High contrast mode ${e.target.checked ? 'enabled' : 'disabled'}.`)}
                      />
                      <span>High Contrast Mode</span>
                    </label>
                  </div>
                </section>
              </div>
            )}

            {/* ── TAB 2: NOTIFICATION PREFERENCES ── */}
            {activeTab === 'notifications' && (
              <div className="adm-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Notification Controls</h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.76rem', color: 'var(--adm-text-dim)' }}>
                    Toggle real-time portal notifications individually. Changes persist immediately in your profile.
                  </p>
                </div>
                {notifItems.map(item => {
                  const enabled = preferences.notifications[item.key];
                  return (
                    <div
                      key={item.key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '1rem',
                        padding: '0.7rem 0.85rem',
                        borderRadius: '8px',
                        border: '1px solid var(--adm-border)'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.title}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-dim)' }}>{item.desc}</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={saving}
                        onClick={() =>
                          void handleSaveUpdate(
                            { notifications: { ...preferences.notifications, [item.key]: !enabled } },
                            `${item.title} turned ${!enabled ? 'ON' : 'OFF'}.`
                          )
                        }
                        className={`adm-btn adm-btn-sm ${enabled ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
                        style={{ minWidth: '68px' }}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── TAB 3: ACCOUNT & SECURITY ── */}
            {activeTab === 'security' && <PortalSettingsSecurityTab />}

            {/* ── TAB 4: REAL LOGGED-IN SESSION INFORMATION ── */}
            {activeTab === 'session' && (
              <div className="adm-card" style={{ padding: '1.1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Active Session Information</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', fontSize: '0.83rem' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Employee Name</div>
                    <div style={{ fontWeight: 700 }}>{sessionInfo?.name || currentUser?.name || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Employee ID</div>
                    <div style={{ fontWeight: 700 }}>{sessionInfo?.employeeId || currentUser?.employeeId || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Current Role</div>
                    <div style={{ fontWeight: 700, color: '#2468C0' }}>{sessionInfo?.role || currentUser?.role || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Department</div>
                    <div style={{ fontWeight: 700 }}>{sessionInfo?.department || currentUser?.department || 'General'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Last Login</div>
                    <div style={{ fontWeight: 700 }}>
                      {sessionInfo?.lastLogin ? formatPortalDateTime(sessionInfo.lastLogin, preferences) : 'Current active session'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Current Session Timezone</div>
                    <div style={{ fontWeight: 700 }}>{sessionInfo?.timezone || preferences.timezone}</div>
                  </div>
                </div>

                <div style={{ paddingTop: '0.85rem', borderTop: '1px solid var(--adm-border)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--adm-text-dim)', marginBottom: '0.5rem' }}>
                    Access Permissions Summary ({sessionInfo?.permissionsSummary?.scopeLevel || currentUser?.role})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    {(sessionInfo?.permissionsSummary?.scopes || ['Personal Workspace Preferences']).map(scope => (
                      <span key={scope} className="adm-badge adm-badge-primary">
                        {scope}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB 5: COMPANY POLICIES & INFORMATION ── */}
            {activeTab === 'policies' && <PortalSettingsPoliciesTab />}

            {/* ── TAB 6: ROLE-BASED GOVERNANCE (Director / HR / Dept Head Only) ── */}
            {activeTab === 'governance' && canViewGovernanceTab && <PortalSettingsGovernanceTab />}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '0.75rem 1.35rem',
            background: 'var(--adm-bg)',
            borderTop: '1px solid var(--adm-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <span style={{ fontSize: '0.75rem', color: 'var(--adm-text-dim)' }}>
            {saving ? t('settings.saving', 'Saving...') : `Synced to PostgreSQL • ${preferences.timezone}`}
          </span>
          <button type="button" onClick={onClose} className="adm-btn adm-btn-primary adm-btn-sm">
            {t('settings.done', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
};
