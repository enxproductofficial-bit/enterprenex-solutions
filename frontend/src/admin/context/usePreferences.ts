import { createContext, useContext } from 'react';
import type { PortalPreferences, SessionInfoData } from '../types/preferences';

export interface PreferencesContextValue {
  preferences: PortalPreferences;
  sessionInfo: SessionInfoData | null;
  roleAccess: {
    isDirector: boolean;
    isHr: boolean;
    isManager: boolean;
    isEmployee: boolean;
  };
  companySecurity: any;
  departmentSettings: any;
  loading: boolean;
  saving: boolean;
  error: string | null;
  refreshSettings: () => Promise<void>;
  updatePreferences: (updates: Partial<PortalPreferences>) => Promise<PortalPreferences | null>;
  applyPreferencesState: (next: PortalPreferences) => void;
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export const usePreferences = (): PreferencesContextValue => {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return ctx;
};
