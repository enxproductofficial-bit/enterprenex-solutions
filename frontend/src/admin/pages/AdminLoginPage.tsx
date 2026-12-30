import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAdmin } from '../context/useAdmin';
import { Lock, Mail, ArrowRight, AlertCircle } from 'lucide-react';
import { EmployeeTermsModal } from '../../components/EmployeeTermsModal';
import type { AdminUser } from '../types';

export const AdminLoginPage: React.FC = () => {
  const { login } = useAdmin();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [twoFactorTempToken, setTwoFactorTempToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  const handleFormLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const inputEmail = email.trim();
    const inputPassword = password.trim();

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: inputEmail, password: inputPassword })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.requires2FA && data.tempToken) {
          setIsLoading(false);
          setTwoFactorTempToken(data.tempToken);
          setTwoFactorCode('');
          return;
        }
        if (data.token) {
          localStorage.setItem('ewms_token', data.token);
          localStorage.setItem('ewms_auth_token', data.token);
        }
        const userObj = data.user;
        const mustChange = Boolean(data.mustChangePassword || userObj?.mustChangePassword);
        const authenticatedUser: AdminUser = {
          id: userObj.id,
          name: userObj.name,
          email: userObj.email,
          role: userObj.role || 'Team Member',
          avatar: userObj.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
          department: userObj.department || 'General',
          status: 'Active',
          lastLogin: 'Just now',
          phone: userObj.phone || '',
          employeeId: userObj.employeeId,
          mustChangePassword: mustChange
        };
        login(authenticatedUser);
        setIsLoading(false);
        navigate(mustChange ? '/create-new-password' : '/admin');
        return;
      }

      const errData = await res.json().catch(() => ({}));
      setIsLoading(false);
      setError(errData.error || 'Authentication failed. Invalid Employee ID/email or password.');
    } catch {
      setIsLoading(false);
      setError('Connection to authentication server failed. Please check server status.');
    }
  };

  const handleVerify2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorTempToken || !twoFactorCode.trim()) return;
    setError('');
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken: twoFactorTempToken, code: twoFactorCode.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIsLoading(false);
        setError(data.error || 'Invalid authenticator or backup recovery code.');
        return;
      }
      if (data.token) {
        localStorage.setItem('ewms_token', data.token);
        localStorage.setItem('ewms_auth_token', data.token);
      }
      const userObj = data.user;
      const mustChange = Boolean(data.mustChangePassword || userObj?.mustChangePassword);
      login({
        id: userObj.id,
        name: userObj.name,
        email: userObj.email,
        role: userObj.role || 'Team Member',
        avatar: userObj.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        department: userObj.department || 'General',
        status: 'Active',
        lastLogin: 'Just now',
        phone: userObj.phone || '',
        employeeId: userObj.employeeId,
        mustChangePassword: mustChange
      });
      setIsLoading(false);
      navigate(mustChange ? '/create-new-password' : '/admin');
    } catch {
      setIsLoading(false);
      setError('Unable to verify 2FA challenge right now.');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--background, #F2F3F5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
        fontFamily: "'Aptos', 'Aptos Display', system-ui, -apple-system, sans-serif"
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'var(--surface, #FFFFFF)',
          border: '1px solid var(--border, #E8E8E8)',
          borderRadius: 'var(--radius-card, 16px)',
          padding: '2.5rem',
          boxShadow: '0 20px 50px rgba(16, 112, 200, 0.07)'
        }}
      >
        {/* Brand Logo & Header */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div
            style={{
              width: '68px',
              height: '68px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '0.85rem',
              background: 'transparent',
              padding: 0
            }}
          >
            <img src="/images/logo.png" alt="Enterprenex Logo" style={{ width: '68px', height: '68px', objectFit: 'contain' }} />
          </div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary, #111827)', margin: 0, letterSpacing: '-0.02em' }}>
            Director & HR Portal
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary, #6B7280)', marginTop: '0.35rem' }}>
            Authorized Executive & Institutional Access Portal
          </p>
        </div>

        {/* Error Alert Box */}
        {error && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '10px',
              padding: '0.75rem 1rem',
              color: '#dc2626',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              marginBottom: '1.25rem'
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleFormLogin}>
          <div className="adm-form-group" style={{ marginBottom: '1.15rem' }}>
            <label className="adm-form-label" style={{ color: 'var(--text-secondary, #6B7280)', fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Official Email or Employee ID
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted, #9CA3AF)' }} />
              <input
                type="text"
                className="reg-input"
                style={{ paddingLeft: '2.5rem' }}
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="director@enterprenexsolution.com"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="adm-form-group" style={{ marginBottom: '1.15rem' }}>
            <label className="adm-form-label" style={{ color: 'var(--text-secondary, #6B7280)', fontSize: '0.82rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Security Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted, #9CA3AF)' }} />
              <input
                type="password"
                className="reg-input"
                style={{ paddingLeft: '2.5rem' }}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password..."
                required
              />
            </div>
          </div>

          {/* Terms and Conditions Option */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.65rem 0.85rem',
              background: 'var(--blue-light, #E6EDF5)',
              border: '1px solid var(--blue-soft, #C8E0F8)',
              borderRadius: '8px',
              fontSize: '0.8rem',
              marginBottom: '1.25rem',
              flexWrap: 'wrap',
              gap: '6px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="checkbox"
                id="adm-terms-checkbox"
                checked={agreeTerms}
                onChange={e => setAgreeTerms(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: 'var(--primary, #1070C8)', cursor: 'pointer' }}
              />
              <label htmlFor="adm-terms-checkbox" style={{ color: 'var(--text-primary, #111827)', cursor: 'pointer', fontWeight: 600 }}>
                Agree to Governance Terms
              </label>
            </div>

            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary, #1070C8)',
                fontWeight: 700,
                textDecoration: 'underline',
                cursor: 'pointer',
                fontSize: '0.78rem'
              }}
            >
              View Institutional Policies
            </button>
          </div>

          {twoFactorTempToken && (
            <div style={{ marginBottom: '1rem', padding: '0.85rem', borderRadius: '8px', background: 'var(--blue-light, #E6EDF5)', border: '1px solid var(--primary, #1070C8)' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px' }}>
                Two-Factor Code Required (6-digit TOTP or Backup Code)
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="reg-input"
                  value={twoFactorCode}
                  onChange={e => setTwoFactorCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleVerify2faSubmit}
                  disabled={isLoading || !twoFactorCode.trim()}
                  className="reg-btn-primary"
                  style={{ whiteSpace: 'nowrap', padding: '0 1rem' }}
                >
                  Verify
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || Boolean(twoFactorTempToken)}
            className="reg-btn-primary"
            style={{ width: '100%', padding: '0.8rem', fontSize: '0.95rem', justifyContent: 'center' }}
          >
            <span>{isLoading ? 'Verifying Executive Clearance...' : 'Authenticate & Open Workspace'}</span>
            {!isLoading && <ArrowRight size={16} />}
          </button>
        </form>

        <div style={{ marginTop: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--border, #E8E8E8)', paddingTop: '1.25rem' }}>
          <Link to="/login" style={{ fontSize: '0.82rem', color: 'var(--primary, #1070C8)', textDecoration: 'none', fontWeight: 700 }}>
            ← Switch to Workforce & Staff Sign In
          </Link>
          <Link to="/" style={{ fontSize: '0.78rem', color: 'var(--text-muted, #9CA3AF)', textDecoration: 'none' }}>
            Back to Public Website
          </Link>
        </div>

        {/* Terms and Conditions Modal */}
        {showTermsModal && (
          <EmployeeTermsModal
            onClose={() => setShowTermsModal(false)}
            onAccept={() => setAgreeTerms(true)}
          />
        )}
      </div>
    </div>
  );
};
