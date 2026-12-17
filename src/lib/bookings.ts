import { getDb } from "@/db";
import { bookingOffers, bookings, establishments, events } from "@/db/schema";
import { and, asc, desc, eq, gt, gte, lt, or, sql } from "drizzle-orm";
import { addDays, BOOKING_TIMEZONE, slotsOn } from "@/lib/booking-utils";
import { getTemplate } from "@/lib/booking-templates";

export type BookingRow = typeof bookings.$inferSelect;
export type BookingOfferRow = typeof bookingOffers.$inferSelect;

// A request holds seats while confirmed, or while pending and not yet expired.
const holdsSeats = or(
  eq(bookings.status, "confirmed"),
  and(eq(bookings.status, "pending"), gt(bookings.expiresAt, sql`now()`))
);

export async function getOffers(establishmentId: number) {
  return getDb()
    .select()
    .from(bookingOffers)
    .where(eq(bookingOffers.establishmentId, establishmentId))
    .orderBy(asc(bookingOffers.order), asc(bookingOffers.id));
}

export async function getActiveOffers(establishmentId: number) {
  return getDb()
    .select()
    .from(bookingOffers)
    .where(and(eq(bookingOffers.establishmentId, establishmentId), eq(bookingOffers.active, true)))
    .orderBy(asc(bookingOffers.order), asc(bookingOffers.id));
}

export async function getOfferById(id: number) {
  const rows = await getDb().select().from(bookingOffers).where(eq(bookingOffers.id, id));
  return rows[0] ?? null;
}

// Public booking page for an establishment: must be live and have bookings on.
export async function getBookableEstablishment(slug: string) {
  const rows = await getDb()
    .select()
    .from(establishments)
    .where(and(eq(establishments.slug, slug), eq(establishments.status, "active"), eq(establishments.bookingEnabled, true)));
  return rows[0] ?? null;
}

// Public booking page for an event: approved, bookings on, not started yet.
export async function getBookableEvent(slug: string) {
  const rows = await getDb()
    .select()
    .from(events)
    .where(
      and(
        eq(events.slug, slug),
        eq(events.status, "approved"),
        eq(events.bookingEnabled, true),
        sql`${events.startsAt} >= (now() at time zone ${BOOKING_TIMEZONE})`
      )
    );
  return rows[0] ?? null;
}

// Seats already taken (pending requests count too, so a full event can't be
// over-requested while the pro hasn't answered yet).
export async function getEventReservedGuests(eventId: number) {
  const [row] = await getDb()
    .select({ total: sql<number>`coalesce(sum(${bookings.guests}), 0)::int` })
    .from(bookings)
    .where(and(eq(bookings.eventId, eventId), holdsSeats));
  return row?.total ?? 0;
}

// Bookable times on one date for a "slot" offer, with the seats left on each
// (null = no limit to show). Times already full are kept with remaining 0, so
// the customer sees them as "Complet" rather than missing.
export async function getSlotAvailability(offer: BookingOfferRow, establishmentHours: string | null | undefined, date: string) {
  const slots = slotsOn(offer.hours ?? establishmentHours, offer.slotInterval, date);
  if (offer.capacity == null) return slots.map((s) => ({ time: s.time, remaining: null as number | null }));

  const rows = await getDb()
    // Visits/appointments count bookings (one at a time), the rest count people.
    .select({
      time: bookings.time,
      guests:
        getTemplate(offer.template).capacityUnit === "bookings"
          ? sql<number>`count(*)::int`
          : sql<number>`sum(${bookings.guests})::int`,
    })
    .from(bookings)
    .where(and(eq(bookings.offerId, offer.id), eq(bookings.date, date), holdsSeats))
    .groupBy(bookings.time);
  const usedAt = new Map(rows.map((r) => [r.time, r.guests]));
  const used = (pick: (time: string) => boolean) =>
    slots.filter((s) => pick(s.time)).reduce((sum, s) => sum + (usedAt.get(s.time) ?? 0), 0);
  // Bookings at a time that's no longer in the schedule still count for the day.
  const offSchedule = [...usedAt.entries()].filter(([t]) => !slots.some((s) => s.time === t)).reduce((a, [, n]) => a + n, 0);

  return slots.map((slot) => {
    let taken: number;
    if (offer.capacityScope === "slot") taken = usedAt.get(slot.time) ?? 0;
    else if (offer.capacityScope === "day") taken = used(() => true) + offSchedule;
    else taken = used((t) => slots.find((s) => s.time === t)!.service === slot.service);
    const left = Math.max(0, offer.capacity! - taken);
    // Counted in bookings: either free (any party size up to maxGuests, no
    // seat counter shown) or full.
    if (getTemplate(offer.template).capacityUnit === "bookings") return { time: slot.time, remaining: left > 0 ? null : 0 };
    return { time: slot.time, remaining: left };
  });
}

// Nights (or rental days) in [start, end) already at the offer's quota.
export async function getFullNights(offer: BookingOfferRow, start: string, end: string) {
  if (offer.capacity == null) return [];
  const rows = await getDb()
    .select({ date: bookings.date, endDate: bookings.endDate })
    .from(bookings)
    .where(and(eq(bookings.offerId, offer.id), lt(bookings.date, end), gt(bookings.endDate, start), holdsSeats));
  const full: string[] = [];
  for (let night = start; night < end; night = addDays(night, 1)) {
    const taken = rows.filter((r) => r.date! <= night && r.endDate! > night).length;
    if (taken >= offer.capacity) full.push(night);
  }
  return full;
}

export async function getBookingsByProfessional(professionalId: number) {
  return getDb()
    .select()
    .from(bookings)
    .where(eq(bookings.professionalId, professionalId))
    .orderBy(desc(bookings.createdAt))
    .limit(500);
}

export async function getPendingBookingsCount(professionalId: number) {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(bookings)
    .where(and(eq(bookings.professionalId, professionalId), eq(bookings.status, "pending")));
  return row?.n ?? 0;
}

export async function getBookingById(id: number) {
  const rows = await getDb().select().from(bookings).where(eq(bookings.id, id));
  return rows[0] ?? null;
}

export async function getBookingByToken(token: string) {
  const rows = await getDb().select().from(bookings).where(eq(bookings.token, token));
  return rows[0] ?? null;
}

// Anti-spam: how many requests this e-mail / phone sent in the last hour.
export async function countRecentRequests(email: string, phone: string) {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(bookings)
    .where(
      and(
        sql`(lower(${bookings.customerEmail}) = ${email.toLowerCase()} or ${bookings.customerPhone} = ${phone})`,
        gte(bookings.createdAt, sql`now() - interval '1 hour'`)
      )
    );
  return row?.n ?? 0;
}
