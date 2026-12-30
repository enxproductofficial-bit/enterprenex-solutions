import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api/client';
import { useAdmin } from './useAdmin';
import { useLanguage } from '../i18n/useLanguage';
import { saveRegionalPrefsCache } from '../utils/istTime';
import {
  DEFAULT_PORTAL_PREFERENCES,
  type PortalPreferences,
  type SessionInfoData
} from '../types/preferences';
import { PreferencesContext } from './usePreferences';

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAdmin();
  const { setLanguage } = useLanguage();

  const [preferences, setPreferences] = useState<PortalPreferences>(() => {
    const savedTheme = localStorage.getItem('ewms_portal_theme');
    return {
      ...DEFAULT_PORTAL_PREFERENCES,
      theme: savedTheme === 'dark' ? 'dark' : 'light'
    };
  });
  const [sessionInfo, setSessionInfo] = useState<SessionInfoData | null>(null);
  const deriveRoleAccess = useCallback((userObj: typeof currentUser) => {
    const r = (userObj?.role || '').toLowerCase();
    const d = (userObj?.department || '').toLowerCase();
    const isDir = r === 'super admin' || r === 'director' || r === 'managing director' || r === 'ceo' || r === 'cmd';
    const isHr = isDir || r === 'hr manager' || r === 'hr' || (r === 'project manager' && d === 'human resources');
    const isMgr = isDir || r === 'project manager' || r === 'manager' || r === 'team lead';
    return {
      isDirector: isDir,
      isHr,
      isManager: isMgr,
      isEmployee: !isDir && !isHr && !isMgr
    };
  }, []);

  const [roleAccess, setRoleAccess] = useState(() => deriveRoleAccess(currentUser));
  const [companySecurity, setCompanySecurity] = useState<any>(null);
  const [departmentSettings, setDepartmentSettings] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutationVersionRef = useRef(0);

  const applyPreferencesLocally = useCallback(
    (next: PortalPreferences) => {
      setPreferences(next);
      setLanguage(next.language);
      localStorage.setItem('ewms_portal_theme', next.theme);
      saveRegionalPrefsCache({
        timezone: next.timezone,
        dateFormat: next.dateFormat,
        timeFormat: next.timeFormat,
        weekStart: next.weekStart
      });
    },
    [setLanguage]
  );

  const refreshSettings = useCallback(async () => {
    const token = localStorage.getItem('ewms_auth_token') || localStorage.getItem('ewms_token');
    if (!currentUser || !token) {
      setSessionInfo(null);
      setCompanySecurity(null);
      setDepartmentSettings(null);
      return;
    }

    const startMutationVersion = mutationVersionRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMySettings();
      if (data?.preferences && mutationVersionRef.current === startMutationVersion) {
        const merged: PortalPreferences = {
          ...DEFAULT_PORTAL_PREFERENCES,
          ...data.preferences,
          notifications: {
            ...DEFAULT_PORTAL_PREFERENCES.notifications,
            ...(data.preferences.notifications || {})
          }
        };
        applyPreferencesLocally(merged);
      }
      if (data?.sessionInfo) setSessionInfo(data.sessionInfo);
      if (data?.roleAccess) setRoleAccess(data.roleAccess);
      setCompanySecurity(data?.companySecurity || null);
      setDepartmentSettings(data?.departmentSettings || null);
    } catch (err: any) {
      setError(err?.message || 'Unable to synchronize portal settings.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, applyPreferencesLocally]);

  useEffect(() => {
    setRoleAccess(deriveRoleAccess(currentUser));
    if (currentUser) {
      void refreshSettings();
    } else {
      setSessionInfo(null);
      setCompanySecurity(null);
      setDepartmentSettings(null);
    }
  }, [currentUser, deriveRoleAccess, refreshSettings]);

  const updatePreferences = useCallback(
    async (updates: Partial<PortalPreferences>): Promise<PortalPreferences | null> => {
      const callVersion = ++mutationVersionRef.current;
      setSaving(true);
      setError(null);
      const previous = preferences;
      const optimistic: PortalPreferences = {
        ...preferences,
        ...updates,
        notifications: updates.notifications
          ? { ...preferences.notifications, ...updates.notifications }
          : preferences.notifications
      };
      applyPreferencesLocally(optimistic);

      try {
        const res = await api.updatePreferences(updates);
        if (res?.preferences && mutationVersionRef.current === callVersion) {
          const synced: PortalPreferences = {
            ...DEFAULT_PORTAL_PREFERENCES,
            ...res.preferences,
            notifications: {
              ...DEFAULT_PORTAL_PREFERENCES.notifications,
              ...(res.preferences.notifications || {})
            }
          };
          applyPreferencesLocally(synced);
          setSessionInfo(prev =>
            prev ? { ...prev, timezone: synced.timezone } : prev
          );
          return synced;
        }
        return optimistic;
      } catch (err: any) {
        applyPreferencesLocally(previous);
        setError(err?.message || 'Failed to save preferences.');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [preferences, applyPreferencesLocally]
  );

  return (
    <PreferencesContext.Provider
      value={{
        preferences,
        sessionInfo,
        roleAccess,
        companySecurity,
        departmentSettings,
        loading,
        saving,
        error,
        refreshSettings,
        updatePreferences,
        applyPreferencesState: applyPreferencesLocally
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
};
