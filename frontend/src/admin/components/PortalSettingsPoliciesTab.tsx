import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { usePreferences } from '../context/usePreferences';
import { formatPortalDateTime } from '../utils/istTime';
import { FileText, Edit3, CheckCircle2, AlertCircle, Shield, Users, Building2, Lock } from 'lucide-react';

interface CompanyPolicyItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  version: string;
  updatedBy: string;
  updatedByRole: string;
  updatedAt: string;
}

export const PortalSettingsPoliciesTab: React.FC = () => {
  const [policies, setPolicies] = useState<CompanyPolicyItem[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editContent, setEditContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getCompanyPolicies();
      const list = res.policies || [];
      setPolicies(list);
      setCanEdit(Boolean(res.canEdit));
      if (list.length > 0 && !selectedSlug) {
        setSelectedSlug(list[0].slug);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to load company policies.' });
    } finally {
      setLoading(false);
    }
  }, [selectedSlug]);

  useEffect(() => {
    void loadPolicies();
  }, [loadPolicies]);

  const activePolicy = policies.find(p => p.slug === selectedSlug) || policies[0];

  const startEdit = () => {
    if (!activePolicy || !canEdit) return;
    setEditTitle(activePolicy.title);
    setEditSummary(activePolicy.summary);
    setEditContent(activePolicy.content);
    setEditing(true);
    setFeedback(null);
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePolicy || !canEdit) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateCompanyPolicy(activePolicy.slug, {
        title: editTitle,
        summary: editSummary,
        content: editContent
      });
      setEditing(false);
      await loadPolicies();
      setFeedback({ type: 'success', text: res.message || 'Policy updated.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update company policy.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div style={{ fontSize: '0.85rem', color: 'var(--adm-text-dim)' }}>Loading official company policies...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {feedback && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.84rem',
            background: feedback.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.12)',
            color: feedback.type === 'success' ? '#047857' : '#dc2626'
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-dim)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {!canEdit && <Lock size={14} />}
          <span>
            {canEdit
              ? 'Authorized HR / Director Access: Select any corporate policy to view or publish updates.'
              : 'Read-only access for employees. Policy revisions are managed exclusively by HR & Management.'}
          </span>
        </div>
      </div>

      {/* Policy selector pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
        {policies.map(p => (
          <button
            key={p.slug}
            type="button"
            onClick={() => { setSelectedSlug(p.slug); setEditing(false); setFeedback(null); }}
            className={`adm-btn adm-btn-sm ${activePolicy?.slug === p.slug ? 'adm-btn-primary' : 'adm-btn-secondary'}`}
          >
            <FileText size={13} />
            <span>{p.title}</span>
          </button>
        ))}
      </div>

      {activePolicy && !editing && (
        <div className="adm-card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{activePolicy.title}</h4>
                <span className="adm-badge adm-badge-primary">v{activePolicy.version}</span>
                <span className="adm-badge adm-badge-neutral">{activePolicy.category}</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-dim)', marginTop: '4px' }}>
                Last updated by {activePolicy.updatedBy} ({activePolicy.updatedByRole}) &bull; {formatPortalDateTime(activePolicy.updatedAt)}
              </div>
            </div>
            {canEdit && (
              <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={startEdit}>
                <Edit3 size={13} /> Edit Policy
              </button>
            )}
          </div>
          <p style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--adm-text-muted)', marginTop: 0 }}>
            {activePolicy.summary}
          </p>
          <div style={{ whiteSpace: 'pre-line', fontSize: '0.84rem', lineHeight: 1.65 }}>
            {activePolicy.content}
          </div>
        </div>
      )}

      {activePolicy && editing && canEdit && (
        <form onSubmit={handleSavePolicy} className="adm-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Edit Policy: {activePolicy.title}</h4>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>Policy Title</label>
            <input className="adm-input" style={{ width: '100%', padding: '0.5rem 0.7rem' }} value={editTitle} onChange={e => setEditTitle(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>Executive Summary</label>
            <textarea className="adm-input" rows={2} style={{ width: '100%', padding: '0.5rem 0.7rem' }} value={editSummary} onChange={e => setEditSummary(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>Policy Clauses & Content</label>
            <textarea className="adm-input" rows={8} style={{ width: '100%', padding: '0.5rem 0.7rem', lineHeight: 1.5 }} value={editContent} onChange={e => setEditContent(e.target.value)} required minLength={20} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={saving}>
              {saving ? 'Publishing...' : 'Publish Policy Update'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export const PortalSettingsGovernanceTab: React.FC = () => {
  const { roleAccess, sessionInfo, companySecurity, departmentSettings, refreshSettings } = usePreferences();

  const [secState, setSecState] = useState<any>({
    enforceTwoFactorForAdmins: Boolean(companySecurity?.enforceTwoFactorForAdmins),
    sessionTimeoutMinutes: companySecurity?.sessionTimeoutMinutes || 1440,
    passwordExpiryDays: companySecurity?.passwordExpiryDays || 90,
    auditRetentionDays: companySecurity?.auditRetentionDays || 365,
    allowEmployeeThemeChange: companySecurity?.allowEmployeeThemeChange !== false,
    allowEmployeeLanguageChange: companySecurity?.allowEmployeeLanguageChange !== false
  });
  const [deptState, setDeptState] = useState<any>({
    department: departmentSettings?.department || sessionInfo?.department || 'General',
    defaultShiftStart: departmentSettings?.defaultShiftStart || '09:30',
    defaultShiftEnd: departmentSettings?.defaultShiftEnd || '18:30',
    requireDailyTaskStandup: departmentSettings?.requireDailyTaskStandup !== false,
    autoNotifyDeadlineHours: departmentSettings?.autoNotifyDeadlineHours || 24,
    weeklyReviewDay: departmentSettings?.weeklyReviewDay || 'Friday',
    notes: departmentSettings?.notes || ''
  });
  const [hrOverview, setHrOverview] = useState<any>(null);
  const [savingSec, setSavingSec] = useState(false);
  const [savingDept, setSavingDept] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (companySecurity) {
      setSecState({
        enforceTwoFactorForAdmins: Boolean(companySecurity.enforceTwoFactorForAdmins),
        sessionTimeoutMinutes: companySecurity.sessionTimeoutMinutes || 1440,
        passwordExpiryDays: companySecurity.passwordExpiryDays || 90,
        auditRetentionDays: companySecurity.auditRetentionDays || 365,
        allowEmployeeThemeChange: companySecurity.allowEmployeeThemeChange !== false,
        allowEmployeeLanguageChange: companySecurity.allowEmployeeLanguageChange !== false
      });
    }
  }, [companySecurity]);

  useEffect(() => {
    if (departmentSettings) {
      setDeptState({
        department: departmentSettings.department || sessionInfo?.department || 'General',
        defaultShiftStart: departmentSettings.defaultShiftStart || '09:30',
        defaultShiftEnd: departmentSettings.defaultShiftEnd || '18:30',
        requireDailyTaskStandup: departmentSettings.requireDailyTaskStandup !== false,
        autoNotifyDeadlineHours: departmentSettings.autoNotifyDeadlineHours || 24,
        weeklyReviewDay: departmentSettings.weeklyReviewDay || 'Friday',
        notes: departmentSettings.notes || ''
      });
    }
  }, [departmentSettings, sessionInfo?.department]);

  useEffect(() => {
    if (roleAccess.isHr || roleAccess.isDirector) {
      api.getHrSettingsOverview()
        .then(res => setHrOverview(res.overview))
        .catch(() => {});
    }
  }, [roleAccess.isHr, roleAccess.isDirector]);

  const handleSaveCompanySecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSec(true);
    setFeedback(null);
    try {
      const res = await api.updateCompanySecurity(secState);
      await refreshSettings();
      setFeedback({ type: 'success', text: res.message || 'Company-wide security configuration saved.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save security settings.' });
    } finally {
      setSavingSec(false);
    }
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDept(true);
    setFeedback(null);
    try {
      const res = await api.updateDepartmentSettings(deptState);
      await refreshSettings();
      setFeedback({ type: 'success', text: res.message || 'Department operational preferences saved.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to save department preferences.' });
    } finally {
      setSavingDept(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {feedback && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.84rem',
            background: feedback.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(220, 38, 38, 0.12)',
            color: feedback.type === 'success' ? '#047857' : '#dc2626'
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Director / Super Admin Only: Company-Wide Security Settings */}
      {roleAccess.isDirector && (
        <form onSubmit={handleSaveCompanySecurity} className="adm-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Shield size={17} color="#2468C0" />
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Director Company-Wide Security Configuration</h4>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Session Timeout (minutes)</label>
              <input
                type="number"
                min={15}
                max={10080}
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={secState.sessionTimeoutMinutes}
                onChange={e => setSecState((s: any) => ({ ...s, sessionTimeoutMinutes: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Password Rotation (days)</label>
              <input
                type="number"
                min={30}
                max={365}
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={secState.passwordExpiryDays}
                onChange={e => setSecState((s: any) => ({ ...s, passwordExpiryDays: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Audit Log Retention (days)</label>
              <input
                type="number"
                min={30}
                max={3650}
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={secState.auditRetentionDays}
                onChange={e => setSecState((s: any) => ({ ...s, auditRetentionDays: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={secState.enforceTwoFactorForAdmins}
                onChange={e => setSecState((s: any) => ({ ...s, enforceTwoFactorForAdmins: e.target.checked }))}
              />
              <span>Require Two-Factor Authentication for Executive, HR & Department Head accounts</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={secState.allowEmployeeThemeChange}
                onChange={e => setSecState((s: any) => ({ ...s, allowEmployeeThemeChange: e.target.checked }))}
              />
              <span>Allow employees to switch Light / Dark appearance themes</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={secState.allowEmployeeLanguageChange}
                onChange={e => setSecState((s: any) => ({ ...s, allowEmployeeLanguageChange: e.target.checked }))}
              />
              <span>Allow employees to switch system interface language</span>
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={savingSec}>
              {savingSec ? 'Saving...' : 'Save Company Security Policy'}
            </button>
          </div>
        </form>
      )}

      {/* HR & Director Only: HR Staff Preferences Overview */}
      {(roleAccess.isHr || roleAccess.isDirector) && hrOverview && (
        <div className="adm-card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Users size={17} color="#2468C0" />
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>HR Workforce Preferences & Security Posture</h4>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
            <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--adm-surface-hover)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Active Accounts</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#2468C0' }}>{hrOverview.activeStaffAccounts}</div>
            </div>
            <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--adm-surface-hover)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>2FA Enrolled</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>{hrOverview.twoFactorEnabledCount}</div>
            </div>
            <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--adm-surface-hover)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Saved Profiles</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#2468C0' }}>{hrOverview.configuredPreferenceProfiles}</div>
            </div>
            <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--adm-surface-hover)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>Published Policies</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#2468C0' }}>{hrOverview.publishedPoliciesCount}</div>
            </div>
          </div>
        </div>
      )}

      {/* Department Head / Director: Department-Specific Settings */}
      {(roleAccess.isManager || roleAccess.isDirector) && (
        <form onSubmit={handleSaveDepartment} className="adm-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={17} color="#2468C0" />
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
              Department Preferences ({deptState.department})
            </h4>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Shift Start (24h HH:MM)</label>
              <input
                type="time"
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={deptState.defaultShiftStart}
                onChange={e => setDeptState((s: any) => ({ ...s, defaultShiftStart: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Shift End (24h HH:MM)</label>
              <input
                type="time"
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={deptState.defaultShiftEnd}
                onChange={e => setDeptState((s: any) => ({ ...s, defaultShiftEnd: e.target.value }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Deadline Reminder (hrs)</label>
              <input
                type="number"
                min={1}
                max={168}
                className="adm-input"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={deptState.autoNotifyDeadlineHours}
                onChange={e => setDeptState((s: any) => ({ ...s, autoNotifyDeadlineHours: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Weekly Review Day</label>
              <select
                className="adm-select"
                style={{ width: '100%', padding: '0.45rem 0.7rem' }}
                value={deptState.weeklyReviewDay}
                onChange={e => setDeptState((s: any) => ({ ...s, weeklyReviewDay: e.target.value }))}
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={deptState.requireDailyTaskStandup}
              onChange={e => setDeptState((s: any) => ({ ...s, requireDailyTaskStandup: e.target.checked }))}
            />
            <span>Require daily sprint standup progress notes from department staff</span>
          </label>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Department Operational Guidelines</label>
            <textarea
              className="adm-input"
              rows={2}
              style={{ width: '100%', padding: '0.45rem 0.7rem' }}
              value={deptState.notes}
              onChange={e => setDeptState((s: any) => ({ ...s, notes: e.target.value }))}
              placeholder="Optional instructions visible for your department workflow..."
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={savingDept}>
              {savingDept ? 'Saving...' : 'Save Department Settings'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
