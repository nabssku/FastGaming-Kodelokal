import crypto from "crypto";

export const WIB_TIMEZONE = "Asia/Jakarta";

export function formatIDR(amount: number): string {
  return `Rp ${Math.max(0, Math.round(amount)).toLocaleString("id-ID")}`;
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function getTodayWibDateString(date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getCurrentWibHour(date = new Date()): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    hour12: false,
  });
  return Number.parseInt(formatter.format(date), 10);
}

export function formatIndonesianDate(
  dateStr: string,
  includeWeekday = true
): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: includeWeekday ? "long" : undefined,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dateObj);
}

export function formatShortIndonesianDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dateObj);
}

export function isSameDayWib(bookingDate: string, now = new Date()): boolean {
  return bookingDate === getTodayWibDateString(now);
}

/**
 * Checks whether a booking satisfies the H-1 (at least 24 hours before start time WIB) cancellation policy.
 */
export function canCustomerCancelBooking(
  bookingDate: string,
  startHour: number,
  now = new Date()
): boolean {
  const isoStartWib = `${bookingDate}T${String(startHour).padStart(2, "0")}:00:00+07:00`;
  const startTime = new Date(isoStartWib);
  if (Number.isNaN(startTime.getTime())) return false;
  const diffMs = startTime.getTime() - now.getTime();
  return diffMs >= 24 * 60 * 60 * 1000;
}

export function generateOrderCode(prefix: "FG" | "FNB", dateStr?: string): string {
  const compactDate = (dateStr || getTodayWibDateString()).replaceAll("-", "");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${compactDate}-${rand}`;
}

export function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function normalizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return `62${digits}`;
}
