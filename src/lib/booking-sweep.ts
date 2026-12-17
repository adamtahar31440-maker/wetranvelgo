import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, categories, establishments, events, professionals } from "@/db/schema";
import { sendBookingCustomerEmail, sendBookingProEmail, type BookingEmailContext } from "@/lib/booking-email";
import { getOfferById, type BookingRow } from "@/lib/bookings";
import { getTemplate } from "@/lib/booking-templates";

// Remind the pro once a request has waited this long without an answer.
const REMIND_AFTER_HOURS = 3;

// Everything the booking e-mails need to know about where a booking was made.
export async function bookingEmailContext(b: BookingRow): Promise<BookingEmailContext & { proEmail: string | null }> {
  const db = getDb();
  const [pro] = await db.select().from(professionals).where(eq(professionals.id, b.professionalId));
  let businessName = pro?.companyName ?? "WeTravelGo";
  let itemTitleForCustomer: string | undefined;
  let rental = false;
  if (b.eventId) {
    const [ev] = await db.select().from(events).where(eq(events.id, b.eventId));
    if (ev) itemTitleForCustomer = ev.title[b.locale] ?? ev.title.fr;
  }
  if (b.establishmentId) {
    const [row] = await db
      .select({ e: establishments, type: categories.type })
      .from(establishments)
      .leftJoin(categories, eq(categories.id, establishments.categoryId))
      .where(eq(establishments.id, b.establishmentId));
    if (row) {
      businessName = row.e.name[b.locale] ?? row.e.name.fr;
      rental = row.type === "location-vehicules";
    }
  }
  if (b.offerId) {
    const offer = await getOfferById(b.offerId);
    if (offer) {
      itemTitleForCustomer = offer.name[b.locale] ?? offer.name.fr;
      rental = getTemplate(offer.template).rental;
    }
  }
  return { booking: b, businessName, itemTitleForCustomer, rental, proEmail: pro?.email ?? null };
}

// Requests nobody answered: nudge the pro once, then expire them (seats are
// already released by then — see holdsSeats in bookings.ts — this just makes
// it official and tells the customer). Run daily by the cron and
// opportunistically whenever a pro opens their bookings or a request comes in.
export async function sweepStaleBookings(opts: { professionalId?: number } = {}) {
  const db = getDb();
  const scope = opts.professionalId ? eq(bookings.professionalId, opts.professionalId) : undefined;

  const expired = await db
    .update(bookings)
    .set({ status: "expired" })
    .where(and(eq(bookings.status, "pending"), lt(bookings.expiresAt, sql`now()`), scope))
    .returning();
  for (const b of expired) {
    await sendBookingCustomerEmail("expired", await bookingEmailContext(b));
  }

  const toRemind = await db
    .update(bookings)
    .set({ reminderSentAt: new Date() })
    .where(
      and(
        eq(bookings.status, "pending"),
        isNull(bookings.reminderSentAt),
        lt(bookings.createdAt, sql`now() - make_interval(hours => ${REMIND_AFTER_HOURS})`),
        sql`${bookings.expiresAt} > now() + interval '30 minutes'`,
        scope
      )
    )
    .returning();
  for (const b of toRemind) {
    const ctx = await bookingEmailContext(b);
    if (ctx.proEmail) await sendBookingProEmail("reminder", ctx.proEmail, ctx);
  }

  return { expired: expired.length, reminded: toRemind.length };
}
