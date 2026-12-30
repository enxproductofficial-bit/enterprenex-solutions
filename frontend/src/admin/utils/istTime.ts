const IST_TIME_ZONE = 'Asia/Kolkata';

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
