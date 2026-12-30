import React from 'react';
import { useAdmin } from '../context/useAdmin';

interface IpRestrictionGuardProps {
  children: React.ReactNode;
}

/**
 * IpRestrictionGuard
 * Enforces configured IP allowlist when enforceIpRestriction is enabled in security settings.
 * Server-side enforcement is also handled via ENFORCE_ADMIN_IP & ALLOWED_ADMIN_IPS.
 */
export const IpRestrictionGuard: React.FC<IpRestrictionGuardProps> = ({ children }) => {
  const { ipSettings, detectedIp } = useAdmin();

  if (ipSettings?.enforceIpRestriction && detectedIp) {
    const normalizedDetected = detectedIp.trim();
    const isAllowed = (ipSettings.allowedIps || []).some(
      entry => entry.ip.trim() === normalizedDetected
    );

    if (!isAllowed) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FFFFFF',
          color: '#111111',
          padding: '2rem',
          fontFamily: 'Figtree, Arial, sans-serif'
        }}>
          <div style={{ maxWidth: '480px', border: '1px solid #E5E7EB', borderRadius: '8px', padding: '2rem', background: '#F2F2F2' }}>
            <h2 style={{ margin: '0 0 0.75rem 0', fontSize: '1.25rem', color: '#111111' }}>Access Restricted by IP Policy</h2>
            <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.9375rem', color: '#374151' }}>
              Your current IP address (<code>{normalizedDetected}</code>) is not on the authorized administrative allowlist.
            </p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
              Contact IT / Super Admin to whitelist your network IP.
            </p>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};
