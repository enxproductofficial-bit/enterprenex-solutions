import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { usePreferences } from '../context/usePreferences';
import { formatPortalDateTime } from '../utils/istTime';
import {
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  Laptop,
  History,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Copy,
  RefreshCw,
  Trash2
} from 'lucide-react';

interface ActiveSessionItem {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  userAgent: string;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface LoginHistoryItem {
  id: string;
  identifier: string;
  email: string | null;
  ipAddress: string;
  deviceLabel: string;
  status: string;
  reason: string | null;
  twoFactorUsed: boolean;
  createdAt: string;
}

export const PortalSettingsSecurityTab: React.FC = () => {
  const { preferences, refreshSettings } = usePreferences();

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Change Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);

  // Two-Factor Auth (TOTP)
  const [setupData, setSetupData] = useState<{ manualKey: string; otpauthUri: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disableMode, setDisableMode] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  // Sessions & History
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [history, setHistory] = useState<LoginHistoryItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [revokingAll, setRevokingAll] = useState(false);

  const loadSecurityLists = useCallback(async () => {
    setLoadingSessions(true);
    setLoadingHistory(true);
    try {
      const [sessRes, histRes] = await Promise.all([
        api.getActiveSessions(),
        api.getLoginHistory('me')
      ]);
      setSessions(sessRes.sessions || []);
      setHistory(histRes.history || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to load active sessions and login history.' });
    } finally {
      setLoadingSessions(false);
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurityLists();
  }, [loadSecurityLists]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    setChangingPwd(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: res.message || 'Password updated successfully.' });
      await loadSecurityLists();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to update password.' });
    } finally {
      setChangingPwd(false);
    }
  };

  const handleStart2faSetup = async () => {
    setFeedback(null);
    setTwoFaBusy(true);
    try {
      const res = await api.setup2fa();
      setSetupData({ manualKey: res.manualKey, otpauthUri: res.otpauthUri });
      setTotpCode('');
      setBackupCodes(null);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to initialize 2FA setup.' });
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleConfirm2faEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setTwoFaBusy(true);
    try {
      const res = await api.enable2fa(totpCode.trim());
      setSetupData(null);
      setTotpCode('');
      setBackupCodes(res.backupCodes || []);
      await refreshSettings();
      setFeedback({ type: 'success', text: res.message || 'Two-factor authentication enabled.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Invalid verification code.' });
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setTwoFaBusy(true);
    try {
      const res = await api.disable2fa(disablePassword, disableCode.trim());
      setDisableMode(false);
      setDisablePassword('');
      setDisableCode('');
      setBackupCodes(null);
      await refreshSettings();
      setFeedback({ type: 'success', text: res.message || 'Two-factor authentication disabled.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to disable 2FA.' });
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setFeedback(null);
    try {
      const res = await api.revokeSession(sessionId);
      setFeedback({ type: 'success', text: res.message || 'Session revoked.' });
      await loadSecurityLists();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to revoke session.' });
    }
  };

  const handleLogoutOthers = async () => {
    setFeedback(null);
    setRevokingAll(true);
    try {
      const res = await api.logoutOtherSessions();
      setFeedback({ type: 'success', text: res.message });
      await loadSecurityLists();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to log out other devices.' });
    } finally {
      setRevokingAll(false);
    }
  };

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).then(() => {
      setFeedback({ type: 'success', text: `${label} copied to clipboard.` });
    }).catch(() => {});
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
            color: feedback.type === 'success' ? '#047857' : '#dc2626',
            border: `1px solid ${feedback.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(220, 38, 38, 0.35)'}`
          }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Change Password */}
      <div className="adm-card" style={{ padding: '1rem 1.15rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <KeyRound size={17} color="#2468C0" />
          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Change Password</h4>
        </div>
        <form onSubmit={handlePasswordChange} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>Current Password</label>
            <input
              type="password"
              className="adm-input"
              style={{ width: '100%', padding: '0.5rem 0.7rem' }}
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>New Password</label>
            <input
              type="password"
              className="adm-input"
              style={{ width: '100%', padding: '0.5rem 0.7rem' }}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: '4px' }}>Confirm New Password</label>
            <input
              type="password"
              className="adm-input"
              style={{ width: '100%', padding: '0.5rem 0.7rem' }}
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.73rem', color: 'var(--adm-text-dim)' }}>
              Min 8 characters with uppercase, lowercase, and number/symbol.
            </span>
            <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={changingPwd}>
              {changingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      {/* 2. Two-Factor Authentication */}
      <div className="adm-card" style={{ padding: '1rem 1.15rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {preferences.twoFactorEnabled ? <ShieldCheck size={18} color="#10b981" /> : <ShieldAlert size={18} color="#d97706" />}
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Two-Factor Authentication (Authenticator App)</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-dim)' }}>
                {preferences.twoFactorEnabled
                  ? `Active • ${preferences.backupCodesRemaining} single-use recovery code(s) remaining`
                  : 'Protect your EWMS account with a 6-digit time-based one-time password (TOTP).'}
              </div>
            </div>
          </div>
          {!preferences.twoFactorEnabled && !setupData && (
            <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={handleStart2faSetup} disabled={twoFaBusy}>
              {twoFaBusy ? 'Generating...' : 'Enable 2FA'}
            </button>
          )}
          {preferences.twoFactorEnabled && !disableMode && (
            <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setDisableMode(true)}>
              Disable 2FA
            </button>
          )}
        </div>

        {setupData && (
          <form onSubmit={handleConfirm2faEnable} style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--adm-border)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', lineHeight: 1.45 }}>
              Add this setup key into Google Authenticator, Microsoft Authenticator, or 1Password, then enter the generated 6-digit code to activate:
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', padding: '0.6rem 0.8rem', background: 'var(--adm-surface-hover)', borderRadius: '8px', border: '1px solid var(--adm-border)' }}>
              <code style={{ fontWeight: 700, fontSize: '0.88rem', letterSpacing: '0.08em' }}>{setupData.manualKey}</code>
              <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => copyText(setupData.manualKey, 'Authenticator key')}>
                <Copy size={13} /> Copy Key
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="Enter 6-digit code"
                className="adm-input"
                style={{ width: '190px', padding: '0.5rem 0.75rem', fontWeight: 700, letterSpacing: '0.15em' }}
                value={totpCode}
                onChange={e => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={twoFaBusy || totpCode.length !== 6}>
                {twoFaBusy ? 'Verifying...' : 'Verify & Activate'}
              </button>
              <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setSetupData(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {backupCodes && backupCodes.length > 0 && (
          <div style={{ marginTop: '0.9rem', padding: '0.85rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: '0.4rem' }}>
              Save Your Single-Use Recovery Codes (shown once):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(90px, 1fr))', gap: '0.4rem', marginBottom: '0.6rem' }}>
              {backupCodes.map(c => (
                <code key={c} style={{ fontSize: '0.78rem', padding: '4px 6px', background: 'var(--adm-surface)', borderRadius: '4px', textAlign: 'center', border: '1px solid var(--adm-border)' }}>
                  {c}
                </code>
              ))}
            </div>
            <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => copyText(backupCodes.join('\n'), 'Backup recovery codes')}>
              <Copy size={13} /> Copy All Codes
            </button>
          </div>
        )}

        {disableMode && (
          <form onSubmit={handleDisable2fa} style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--adm-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
            <input
              type="password"
              placeholder="Current Password"
              className="adm-input"
              style={{ padding: '0.5rem 0.7rem' }}
              value={disablePassword}
              onChange={e => setDisablePassword(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="6-digit TOTP or backup code"
              className="adm-input"
              style={{ padding: '0.5rem 0.7rem' }}
              value={disableCode}
              onChange={e => setDisableCode(e.target.value)}
              required
            />
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={twoFaBusy}>
                {twoFaBusy ? 'Disabling...' : 'Confirm Disable'}
              </button>
              <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => setDisableMode(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 3. Active Login Sessions */}
      <div className="adm-card" style={{ padding: '1rem 1.15rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Laptop size={17} color="#2468C0" />
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Active Login Sessions ({sessions.length})</h4>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => void loadSecurityLists()} title="Refresh sessions">
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              className="adm-btn adm-btn-secondary adm-btn-sm"
              onClick={handleLogoutOthers}
              disabled={revokingAll || sessions.filter(s => !s.isCurrent).length === 0}
            >
              <LogOut size={13} /> {revokingAll ? 'Signing out...' : 'Logout All Other Devices'}
            </button>
          </div>
        </div>

        {loadingSessions ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-dim)' }}>Loading active sessions...</div>
        ) : sessions.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-dim)' }}>No active device sessions recorded.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {sessions.map(sess => (
              <div
                key={sess.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  padding: '0.65rem 0.8rem',
                  borderRadius: '8px',
                  border: '1px solid var(--adm-border)',
                  background: sess.isCurrent ? 'var(--adm-primary-soft)' : 'transparent'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.84rem' }}>
                    <span>{sess.deviceLabel}</span>
                    {sess.isCurrent && (
                      <span className="adm-badge adm-badge-primary" style={{ fontSize: '0.68rem' }}>Current Device</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-dim)', marginTop: '2px' }}>
                    IP: {sess.ipAddress} &bull; Last active: {formatPortalDateTime(sess.lastActiveAt)}
                  </div>
                </div>
                {!sess.isCurrent && (
                  <button type="button" className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => void handleRevokeSession(sess.id)}>
                    <Trash2 size={13} /> Sign Out
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Login History */}
      <div className="adm-card" style={{ padding: '1rem 1.15rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <History size={17} color="#2468C0" />
          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Recent Login History</h4>
        </div>
        {loadingHistory ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-dim)' }}>Loading login audit trail...</div>
        ) : history.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-dim)' }}>No login events logged yet.</div>
        ) : (
          <div className="adm-table-container" style={{ maxHeight: '220px', overflowY: 'auto' }}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Device</th>
                  <th>IP</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map(item => (
                  <tr key={item.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatPortalDateTime(item.createdAt)}</td>
                    <td>{item.deviceLabel}</td>
                    <td><code>{item.ipAddress}</code></td>
                    <td>
                      <span
                        className={`adm-badge ${
                          item.status === 'SUCCESS' ? 'adm-badge-success' : 'adm-badge-danger'
                        }`}
                      >
                        {item.status}{item.twoFactorUsed ? ' • 2FA' : ''}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
