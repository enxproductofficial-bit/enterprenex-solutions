const IST_TIME_ZONE = 'Asia/Kolkata';
const REGIONAL_CACHE_KEY = 'ewms_regional_prefs';

export type PortalDateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type PortalTimeFormat = '12h' | '24h';
export type PortalWeekStart = 'Monday' | 'Sunday';

export interface RegionalFormatPrefs {
  timezone: string;
  dateFormat: PortalDateFormat;
  timeFormat: PortalTimeFormat;
  weekStart: PortalWeekStart;
}

const DEFAULT_REGIONAL: RegionalFormatPrefs = {
  timezone: IST_TIME_ZONE,
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  weekStart: 'Monday'
};

export function saveRegionalPrefsCache(prefs: Partial<RegionalFormatPrefs>): void {
  try {
    const merged = { ...getSavedRegionalPrefs(), ...prefs };
    localStorage.setItem(REGIONAL_CACHE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

export function getSavedRegionalPrefs(): RegionalFormatPrefs {
  try {
    const raw = localStorage.getItem(REGIONAL_CACHE_KEY);
    if (!raw) return DEFAULT_REGIONAL;
    const parsed = JSON.parse(raw);
    return {
      timezone: parsed.timezone || IST_TIME_ZONE,
      dateFormat:
        parsed.dateFormat === 'MM/DD/YYYY' || parsed.dateFormat === 'YYYY-MM-DD'
          ? parsed.dateFormat
          : 'DD/MM/YYYY',
      timeFormat: parsed.timeFormat === '24h' ? '24h' : '12h',
      weekStart: parsed.weekStart === 'Sunday' ? 'Sunday' : 'Monday'
    };
  } catch {
    return DEFAULT_REGIONAL;
  }
}

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
});

const istTimeWithSecondsFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true
});

const istHourMinuteFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
});

export function getIstDateString(date: Date = new Date()): string {
  return istDateFormatter.format(date);
}

export function getIstTimeString(date: Date = new Date(), withSeconds = false): string {
  return withSeconds ? istTimeWithSecondsFormatter.format(date) : istTimeFormatter.format(date);
}

export function getIstHourMinute(date: Date = new Date()): { hour: number; minute: number } {
  const parts = istHourMinuteFormatter.formatToParts(date);
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
  return { hour, minute };
}

export function formatPortalDate(
  input: Date | string | number,
  override?: Partial<RegionalFormatPrefs>
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input || '');
  const prefs = { ...getSavedRegionalPrefs(), ...override };
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: prefs.timezone || IST_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    const yyyy = parts.find(p => p.type === 'year')?.value || '2026';
    const mm = parts.find(p => p.type === 'month')?.value || '01';
    const dd = parts.find(p => p.type === 'day')?.value || '01';

    if (prefs.dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    if (prefs.dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return istDateFormatter.format(date);
  }
}

export function formatPortalTime(
  input: Date | string | number,
  withSeconds = false,
  override?: Partial<RegionalFormatPrefs>
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input || '');
  const prefs = { ...getSavedRegionalPrefs(), ...override };
  const hour12 = prefs.timeFormat !== '24h';
  try {
    return new Intl.DateTimeFormat(hour12 ? 'en-US' : 'en-GB', {
      timeZone: prefs.timezone || IST_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
      hour12
    }).format(date);
  } catch {
    return getIstTimeString(date, withSeconds);
  }
}

export function formatPortalDateTime(
  input: Date | string | number,
  override?: Partial<RegionalFormatPrefs>
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return 'Never';
  return `${formatPortalDate(date, override)} ${formatPortalTime(date, false, override)}`;
}

export function getCalendarWeekdayHeaders(weekStart?: PortalWeekStart): string[] {
  const ws = weekStart || getSavedRegionalPrefs().weekStart;
  return ws === 'Monday'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
}
