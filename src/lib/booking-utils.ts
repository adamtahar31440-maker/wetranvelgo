// Pure helpers for the booking-request feature — no DB access, safe to import
// from client components.

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://wetravelgo.com";

// Every active city is in Morocco today (same assumption as events.ts) —
// becomes a per-city column the day a city outside it opens.
export const BOOKING_TIMEZONE = "Africa/Casablanca";

export type BookingKind = "slot" | "stay" | "event";
export type BookingStatus = "pending" | "confirmed" | "declined" | "cancelled";

// Where a booking came from — appended to share links as ?src=..., so the pro
// sees which network actually brings them customers.
export const BOOKING_SOURCES = ["instagram", "facebook", "tiktok", "whatsapp", "qr", "site"] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number] | "other";

export function normalizeSource(value: string | null | undefined): BookingSource | null {
  if (!value) return null;
  const v = value.toLowerCase().trim();
  return (BOOKING_SOURCES as readonly string[]).includes(v) ? (v as BookingSource) : "other";
}

// Categories where people book a period (arrival → departure) rather than a
// time slot on one day.
const STAY_CATEGORIES = ["hebergement", "location-vehicules"];
export function defaultKindForCategory(categoryType: string | undefined | null): "slot" | "stay" {
  return categoryType && STAY_CATEGORIES.includes(categoryType) ? "stay" : "slot";
}

// One link per business: the customer then picks what to book (room,
// restaurant, hammam...) when the pro offers several things.
export function establishmentBookingUrl(slug: string, opts: { src?: string } = {}) {
  return `${SITE_URL}/reserver/${slug}${opts.src ? `?src=${opts.src}` : ""}`;
}

export function eventBookingUrl(slug: string, opts: { src?: string } = {}) {
  return `${SITE_URL}/reserver/evenement/${slug}${opts.src ? `?src=${opts.src}` : ""}`;
}

// ---- Dates (local wall-clock strings: "YYYY-MM-DD" / "HH:MM") ----

export function nowLocal(): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: BOOKING_TIMEZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date());
  const [date, time] = parts.split(" ");
  return { date, time: time.slice(0, 5) };
}

export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

// Monday = 0 … Sunday = 6 (matches the hours editor's day order).
export function weekdayIndex(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function toMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

// The earliest moment a new request may target, given the pro's notice.
export function earliestBookable(minNoticeHours: number) {
  const now = nowLocal();
  const total = toMinutes(now.time) + Math.max(0, minNoticeHours) * 60;
  return { date: addDays(now.date, Math.floor(total / 1440)), time: fromMinutes(total % 1440) };
}

// ---- Opening hours → bookable time slots ----
// establishments.hours.fr is written by HoursEditor as one line per day:
// "Lundi: 09:00–14:00, 19:00–23:00" or "Mardi: Fermé".

const FR_DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DEFAULT_RANGE = { open: "08:00", close: "23:30" };

type Range = { open: string; close: string };

// null for a day = no information (any time is fine), [] = closed.
function parseHours(hoursFr: string | null | undefined): (Range[] | null)[] {
  const lines = (hoursFr ?? "").split("\n");
  return FR_DAYS.map((day) => {
    const line = lines.find((l) => l.trim().toLowerCase().startsWith(day));
    if (!line) return null;
    const rest = line.slice(line.indexOf(":") + 1).trim();
    if (!rest) return null;
    if (rest.toLowerCase().startsWith("ferm")) return [];
    const ranges = rest
      .split(",")
      .map((r) => r.split(/[–-]/).map((s) => s.trim()))
      .filter(([o, c]) => o && c && isValidTime(o) && isValidTime(c))
      .map(([open, close]) => ({ open, close }));
    return ranges.length > 0 ? ranges : null;
  });
}

export type Slot = { time: string; service: number };

// Every bookable time of the day, tagged with the opening range ("service":
// lunch = 0, dinner = 1...) it belongs to — quotas can be counted per service.
function slotsForRanges(ranges: Range[], interval: number): Slot[] {
  const step = Math.max(5, interval || 30);
  const byTime = new Map<number, number>();
  ranges.forEach(({ open, close }, service) => {
    const start = toMinutes(open);
    let end = toMinutes(close);
    // Past-midnight closing ("19:00–01:00"): slots run until the end of the day.
    if (end <= start) end = 24 * 60;
    for (let t = start; t < end; t += step) if (!byTime.has(t)) byTime.set(t, service);
  });
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([t, service]) => ({ time: fromMinutes(t), service }));
}

// Bookable times for each weekday (Monday first); an empty list = closed.
// Days with no hours entered at all fall back to 08:00–23:30.
export function slotsByWeekday(hoursFr: string | null | undefined, interval = 30): Slot[][] {
  return parseHours(hoursFr).map((ranges) => slotsForRanges(ranges ?? [DEFAULT_RANGE], interval));
}

export function slotsOn(hoursFr: string | null | undefined, interval: number, date: string): Slot[] {
  return slotsByWeekday(hoursFr, interval)[weekdayIndex(date)];
}

// Does [start, end] overlap the pro's vacation window?
export function overlapsVacation(
  start: string,
  end: string | null,
  vacationStart: string | null | undefined,
  vacationEnd: string | null | undefined
) {
  if (!vacationStart || !vacationEnd) return false;
  const last = end ?? start;
  return start <= vacationEnd && last >= vacationStart;
}

export function nightsBetween(start: string, end: string) {
  const [y1, m1, d1] = start.split("-").map(Number);
  const [y2, m2, d2] = end.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function formatBookingDate(date: string, locale: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "full" }).format(new Date(Date.UTC(y, m - 1, d)));
}

// A local wall-clock moment in BOOKING_TIMEZONE → the real instant.
export function localToUtc(date: string, time = "00:00") {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, hh, mm);
  // Offset of the zone at that moment (Morocco switches for Ramadan).
  const zoned = new Date(new Date(asUtc).toLocaleString("en-US", { timeZone: BOOKING_TIMEZONE }));
  const utc = new Date(new Date(asUtc).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(asUtc - (zoned.getTime() - utc.getTime()));
}

// Unanswered requests stop holding seats after 24h, or at the booked moment
// if that comes first.
export const PENDING_TTL_HOURS = 24;
export function pendingExpiry(start: Date, now = new Date()) {
  const ttl = new Date(now.getTime() + PENDING_TTL_HOURS * 3600 * 1000);
  return start < ttl ? start : ttl;
}
