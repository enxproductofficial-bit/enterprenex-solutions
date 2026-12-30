"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIstDateString = getIstDateString;
exports.getIstTimeString = getIstTimeString;
exports.getIstClockParts = getIstClockParts;
exports.isIstLateArrival = isIstLateArrival;
exports.isIstEarlyCheckout = isIstEarlyCheckout;
const IST_TIME_ZONE = 'Asia/Kolkata';
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});
const timeFormatter12h = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
});
const clockPartsFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
});
/**
 * Returns the YYYY-MM-DD calendar date in Asia/Kolkata (IST, UTC+05:30).
 */
function getIstDateString(date = new Date()) {
    return dateFormatter.format(date);
}
/**
 * Returns the 12-hour formatted time (e.g. "09:30 AM") in Asia/Kolkata (IST).
 */
function getIstTimeString(date = new Date()) {
    return timeFormatter12h.format(date);
}
/**
 * Returns 24-hour IST clock components { hour, minute, second } regardless of host OS timezone.
 */
function getIstClockParts(date = new Date()) {
    const parts = clockPartsFormatter.formatToParts(date);
    const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0') % 24;
    const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
    const second = Number(parts.find(p => p.type === 'second')?.value ?? '0');
    return { hour, minute, second };
}
/**
 * Standard shift start is 09:30 IST. Arrivals at 09:31 IST or later are Late.
 */
function isIstLateArrival(date = new Date()) {
    const { hour, minute } = getIstClockParts(date);
    return hour > 9 || (hour === 9 && minute > 30);
}
/**
 * Standard shift ends at 18:00 IST. Departures before 18:00 IST are early checkouts.
 */
function isIstEarlyCheckout(date = new Date()) {
    const { hour } = getIstClockParts(date);
    return hour < 18;
}
