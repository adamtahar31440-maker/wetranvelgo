"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { waitUntil } from "@vercel/functions";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookingOffers, bookings, categories, establishments } from "@/db/schema";
import { safeCurrentUser as currentUser } from "@/lib/auth";
import { getProfessionalByClerkId } from "@/lib/admin-data";
import {
  countRecentRequests,
  getBookableEvent,
  getBookingById,
  getBookingByToken,
  getEventReservedGuests,
  getFullNights,
  getOfferById,
  getOffers,
  getSlotAvailability,
} from "@/lib/bookings";
import {
  addDays,
  earliestBookable,
  isValidDate,
  isValidTime,
  localToUtc,
  normalizeSource,
  nowLocal,
  overlapsVacation,
  pendingExpiry,
} from "@/lib/booking-utils";
import { sendBookingCustomerEmail, sendBookingProEmail } from "@/lib/booking-email";
import { bookingEmailContext, sweepStaleBookings } from "@/lib/booking-sweep";
import { translateFields } from "@/lib/translate";
import { ALL_LOCALES } from "@/lib/localized-form";
import { truncate } from "@/lib/truncate";
import { toBookingLocale } from "@/lib/booking-i18n";
import { ALL_PRESETS, getTemplate, presetsForEstablishment, type BookingTemplate } from "@/lib/booking-templates";
import frMessages from "../../messages/fr.json";

const FR_BOOKING = frMessages.booking;

// Largest party for an event request (events have no per-offer setting).
const EVENT_MAX_GUESTS = 20;
// Requests per e-mail/phone per hour before we assume abuse.
const MAX_REQUESTS_PER_HOUR = 5;
// A real person needs more than this to fill the form.
const MIN_FILL_MS = 2500;

type EstablishmentRow = typeof establishments.$inferSelect;
type OfferRow = typeof bookingOffers.$inferSelect;

// ============================================================================
// Customer side (public, no account)
// ============================================================================

async function loadBookableOffer(offerId: number) {
  const offer = await getOfferById(offerId);
  if (!offer || !offer.active) return null;
  const [est] = await getDb().select().from(establishments).where(eq(establishments.id, offer.establishmentId));
  if (!est || est.status !== "active" || !est.bookingEnabled || !est.professionalId) return null;
  return { offer, est };
}

function bookingWindow(est: EstablishmentRow) {
  const today = nowLocal().date;
  return {
    today,
    earliest: earliestBookable(est.bookingMinNoticeHours),
    lastDate: addDays(today, Math.max(1, est.bookingMaxDaysAhead)),
  };
}

export type SlotTimes = { closed: boolean; times: { time: string; remaining: number | null }[] };

// Times the customer can pick on one date, with the seats left on each.
export async function getBookableTimes(offerId: number, date: string): Promise<SlotTimes> {
  const loaded = await loadBookableOffer(offerId);
  if (!loaded || loaded.offer.kind !== "slot" || !isValidDate(date)) return { closed: true, times: [] };
  const { offer, est } = loaded;
  const { earliest, today, lastDate } = bookingWindow(est);
  if (date < today || date > lastDate || overlapsVacation(date, null, est.vacationStart, est.vacationEnd)) {
    return { closed: true, times: [] };
  }
  const all = await getSlotAvailability(offer, est.hours?.fr, date);
  if (all.length === 0) return { closed: true, times: [] };
  const times = all.filter((s) => date > earliest.date || (date === earliest.date && s.time >= earliest.time));
  return { closed: false, times };
}

// Nights already full between two dates, for a "stay" offer.
export async function getUnavailableNights(offerId: number, start: string, end: string): Promise<string[]> {
  const loaded = await loadBookableOffer(offerId);
  if (!loaded || loaded.offer.kind !== "stay" || !isValidDate(start) || !isValidDate(end) || end <= start) return [];
  if (end > addDays(start, 60)) return [];
  return getFullNights(loaded.offer, start, end);
}

export type SubmitBookingState = { ok: boolean; error?: string; token?: string; email?: string };

function field(formData: FormData, name: string, max: number) {
  return truncate(String(formData.get(name) ?? "").trim(), max);
}

export async function submitBooking(_prev: SubmitBookingState, formData: FormData): Promise<SubmitBookingState> {
  try {
    return await submitBookingInner(formData);
  } catch (err) {
    console.error("submitBooking failed", err);
    return { ok: false, error: "errorGeneric" };
  }
}

async function submitBookingInner(formData: FormData): Promise<SubmitBookingState> {
  // Bots: hidden field filled, or form sent faster than a human could.
  if (field(formData, "website", 200)) return { ok: false, error: "errorGeneric" };
  const startedAt = Number(formData.get("startedAt"));
  if (!startedAt || Date.now() - startedAt < MIN_FILL_MS) return { ok: false, error: "errorGeneric" };

  const name = field(formData, "name", 160);
  const email = field(formData, "email", 255).toLowerCase();
  const phone = field(formData, "phone", 64);
  const message = field(formData, "message", 1000) || null;
  const locale = toBookingLocale(field(formData, "lang", 8));
  const source = normalizeSource(field(formData, "src", 24));
  const guests = Math.floor(Number(formData.get("guests")));

  if (!name || !email || !phone || formData.get("consent") !== "on") return { ok: false, error: "errorMissing" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "errorEmail" };
  if (phone.replace(/\D/g, "").length < 8) return { ok: false, error: "errorPhone" };
  if (!Number.isFinite(guests) || guests < 1) return { ok: false, error: "errorGuests" };
  if ((await countRecentRequests(email, phone)) >= MAX_REQUESTS_PER_HOUR) return { ok: false, error: "errorTooMany" };

  const base = {
    customerName: name,
    customerEmail: email,
    customerPhone: phone,
    message,
    locale,
    source,
    guests,
    token: randomBytes(24).toString("base64url"),
  };

  let values: typeof bookings.$inferInsert;

  const eventSlug = field(formData, "eventSlug", 160);
  if (eventSlug) {
    const event = await getBookableEvent(eventSlug);
    if (!event) return { ok: false, error: "errorDate" };
    if (guests > EVENT_MAX_GUESTS) return { ok: false, error: "errorGuests" };
    if (event.bookingCapacity != null && (await getEventReservedGuests(event.id)) + guests > event.bookingCapacity) {
      return { ok: false, error: "errorFull" };
    }
    const [date, time] = event.startsAt.split(/[ T]/);
    values = {
      ...base,
      professionalId: event.professionalId,
      establishmentId: event.establishmentId,
      eventId: event.id,
      itemTitle: truncate(event.title.fr, 200),
      kind: "event",
      date,
      time: time.slice(0, 5),
      expiresAt: pendingExpiry(localToUtc(date, time.slice(0, 5))),
    };
  } else {
    const loaded = await loadBookableOffer(Number(formData.get("offerId")));
    if (!loaded) return { ok: false, error: "errorDate" };
    const { offer, est } = loaded;
    if (guests > offer.maxGuests) return { ok: false, error: "errorGuests" };
    const { earliest, today, lastDate } = bookingWindow(est);
    const date = field(formData, "date", 10);
    if (!isValidDate(date) || date < today || date > lastDate) return { ok: false, error: "errorDate" };

    let time: string | null = null;
    let endDate: string | null = null;
    if (offer.kind === "stay") {
      endDate = field(formData, "endDate", 10);
      if (!isValidDate(endDate) || endDate <= date) return { ok: false, error: "errorDates" };
      if (date < earliest.date || endDate > addDays(date, 60)) return { ok: false, error: "errorDate" };
      if (overlapsVacation(date, addDays(endDate, -1), est.vacationStart, est.vacationEnd)) return { ok: false, error: "errorDate" };
      if ((await getFullNights(offer, date, endDate)).length > 0) return { ok: false, error: "errorFull" };
    } else {
      time = field(formData, "time", 5);
      if (!isValidTime(time)) return { ok: false, error: "errorTime" };
      if (date < earliest.date || (date === earliest.date && time < earliest.time)) return { ok: false, error: "errorTime" };
      if (overlapsVacation(date, null, est.vacationStart, est.vacationEnd)) return { ok: false, error: "errorDate" };
      const slot = (await getSlotAvailability(offer, est.hours?.fr, date)).find((s) => s.time === time);
      if (!slot) return { ok: false, error: "errorTime" };
      if (slot.remaining != null && slot.remaining < guests) return { ok: false, error: "errorFull" };
    }

    values = {
      ...base,
      professionalId: est.professionalId!,
      establishmentId: est.id,
      offerId: offer.id,
      itemTitle: truncate(offer.name.fr, 200),
      kind: offer.kind,
      date,
      time,
      endDate,
      expiresAt: pendingExpiry(localToUtc(date, time ?? "12:00")),
    };
  }

  const [created] = await getDb().insert(bookings).values(values).returning();

  waitUntil(
    (async () => {
      const ctx = await bookingEmailContext(created);
      await Promise.all([
        ctx.proEmail ? sendBookingProEmail("new", ctx.proEmail, ctx) : null,
        sendBookingCustomerEmail("received", ctx),
      ]);
      await sweepStaleBookings({ professionalId: created.professionalId });
    })()
  );

  return { ok: true, token: created.token, email };
}

// The customer cancels from their status page (link in every e-mail).
export async function cancelBookingByToken(token: string) {
  const booking = await getBookingByToken(token);
  if (!booking || !["pending", "confirmed"].includes(booking.status)) return;
  if (booking.date && booking.date < nowLocal().date) return;
  const [updated] = await getDb()
    .update(bookings)
    .set({ status: "cancelled", cancelledBy: "customer", respondedAt: new Date() })
    .where(eq(bookings.id, booking.id))
    .returning();
  waitUntil(
    (async () => {
      const ctx = await bookingEmailContext(updated);
      if (ctx.proEmail) await sendBookingProEmail("customerCancelled", ctx.proEmail, ctx);
    })()
  );
  revalidatePath(`/reservation/${token}`);
}

// ============================================================================
// Pro side
// ============================================================================

const PRO_CAN_EDIT_STATUSES = ["pending", "validated"];

async function requireProfessional() {
  const user = await currentUser();
  if (!user) throw new Error("Unauthorized");
  const professional = await getProfessionalByClerkId(user.id);
  if (!professional || !PRO_CAN_EDIT_STATUSES.includes(professional.status)) throw new Error("Forbidden");
  return professional;
}

async function requireOwnEstablishment(establishmentId: number) {
  const professional = await requireProfessional();
  const [est] = await getDb().select().from(establishments).where(eq(establishments.id, establishmentId));
  if (!est || est.professionalId !== professional.id) throw new Error("Forbidden");
  return { professional, est };
}

function settingsPath(locale: string, establishmentId: number) {
  return `/${locale}/pro/dashboard/reservations/reglages?establishment=${establishmentId}`;
}

function offerValuesFromTemplate(template: BookingTemplate) {
  return {
    template: template.key,
    kind: template.kind,
    maxGuests: template.defaults.maxGuests,
    slotInterval: template.defaults.slotInterval,
    capacity: template.defaults.capacity,
    capacityScope: template.defaults.capacityScope,
    durationMinutes: template.defaults.durationMinutes,
  };
}

// First activation: "Que vos clients peuvent-ils réserver chez vous ?" — one
// offer per checked activity (Table, Chambre, Hammam...), named in French
// (the canonical language) and translated in the background.
export async function activateBooking(formData: FormData) {
  const establishmentId = Number(formData.get("establishmentId"));
  const locale = String(formData.get("locale") ?? "fr");
  const { est } = await requireOwnEstablishment(establishmentId);
  const db = getDb();

  const existing = await getOffers(est.id);
  if (existing.length === 0) {
    const [cat] = await db.select().from(categories).where(eq(categories.id, est.categoryId));
    const offered = presetsForEstablishment(cat?.type, est);
    const checked = new Set(formData.getAll("presets").map(String));
    const picked = [...offered, ...ALL_PRESETS].filter(
      (p, i, all) => checked.has(p.id) && all.findIndex((q) => q.id === p.id) === i
    );
    const otherName = field(formData, "otherName", 120);
    const toCreate = picked.map((p) => ({ template: getTemplate(p.template), name: FR_BOOKING[p.nameKey as keyof typeof FR_BOOKING] as string }));
    if (otherName) toCreate.push({ template: getTemplate("other"), name: otherName });
    if (toCreate.length === 0) redirect(`${settingsPath(locale, est.id)}&error=nothing`);

    for (const [order, item] of toCreate.entries()) {
      const [offer] = await db
        .insert(bookingOffers)
        .values({ ...offerValuesFromTemplate(item.template), establishmentId: est.id, name: { fr: item.name }, order })
        .returning();
      waitUntil(translateOffer(offer.id, item.name, null));
    }
  }

  await db.update(establishments).set({ bookingEnabled: true }).where(eq(establishments.id, est.id));
  revalidatePath("/", "layout");
  redirect(`${settingsPath(locale, est.id)}&saved=1`);
}

export async function setBookingEnabled(establishmentId: number, enabled: boolean) {
  const { est } = await requireOwnEstablishment(establishmentId);
  if (enabled && (await getOffers(est.id)).filter((o) => o.active).length === 0) throw new Error("No active offer");
  await getDb().update(establishments).set({ bookingEnabled: enabled }).where(eq(establishments.id, est.id));
  revalidatePath("/", "layout");
}

function intIn(value: FormDataEntryValue | null, min: number, max: number, fallback: number) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && String(value ?? "").trim() !== "" ? Math.min(max, Math.max(min, n)) : fallback;
}

export async function saveBookingRules(formData: FormData) {
  const establishmentId = Number(formData.get("establishmentId"));
  const locale = String(formData.get("locale") ?? "fr");
  const { est } = await requireOwnEstablishment(establishmentId);
  await getDb()
    .update(establishments)
    .set({
      bookingMinNoticeHours: intIn(formData.get("minNoticeHours"), 0, 720, est.bookingMinNoticeHours),
      bookingMaxDaysAhead: intIn(formData.get("maxDaysAhead"), 1, 365, est.bookingMaxDaysAhead),
    })
    .where(eq(establishments.id, est.id));
  revalidatePath("/", "layout");
  redirect(`${settingsPath(locale, est.id)}&saved=1`);
}

async function translateOffer(offerId: number, name: string | null, description: string | null) {
  const fields: Record<string, string> = {};
  if (name) fields.name = name;
  if (description) fields.description = description;
  if (Object.keys(fields).length === 0) return;
  const translated = await translateFields(fields, ALL_LOCALES, "fr");
  const offer = await getOfferById(offerId);
  if (!offer) return;
  await getDb()
    .update(bookingOffers)
    .set({
      ...(name && offer.name.fr === name ? { name: { ...translated.name, fr: name } } : {}),
      ...(description && offer.description?.fr === description
        ? { description: { ...translated.description, fr: description } }
        : {}),
    })
    .where(eq(bookingOffers.id, offerId));
}

const SLOT_INTERVALS = [15, 20, 30, 45, 60, 90, 120];
const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480, 600];

export async function saveOffer(formData: FormData) {
  const establishmentId = Number(formData.get("establishmentId"));
  const locale = String(formData.get("locale") ?? "fr");
  const { est } = await requireOwnEstablishment(establishmentId);
  const db = getDb();

  const id = Number(formData.get("id")) || null;
  const existing: OfferRow | null = id ? await getOfferById(id) : null;
  if (id && (!existing || existing.establishmentId !== est.id)) throw new Error("Forbidden");

  const name = field(formData, "name", 120);
  if (!name) throw new Error("Missing name");
  const description = field(formData, "description", 500);
  const template = getTemplate(String(formData.get("template") ?? existing?.template ?? "other"));
  // Only a free-form "Autre" offer lets the pro choose slot vs stay.
  const kind = template.key === "other" ? (formData.get("kind") === "stay" ? "stay" : "slot") : template.kind;
  const interval = Number(formData.get("slotInterval"));
  const capacityRaw = String(formData.get("capacity") ?? "").trim();
  const scope = String(formData.get("capacityScope") ?? "");
  const priceRaw = String(formData.get("priceMad") ?? "").trim();
  const durationRaw = Number(formData.get("durationMinutes"));
  const customHours = formData.get("hoursMode") === "custom";

  const values = {
    template: template.key,
    kind,
    // A table (or a visit...) never carries a price, whatever was posted.
    priceMad: template.price !== "none" && priceRaw ? intIn(priceRaw, 0, 1_000_000, 0) : null,
    maxGuests: intIn(formData.get("maxGuests"), 1, 500, template.defaults.maxGuests),
    slotInterval: SLOT_INTERVALS.includes(interval) ? interval : template.defaults.slotInterval,
    capacity: capacityRaw ? intIn(capacityRaw, 1, 100_000, 1) : null,
    capacityScope: ["slot", "service", "day"].includes(scope) ? scope : template.defaults.capacityScope,
    durationMinutes: template.hasDuration && DURATIONS.includes(durationRaw) ? durationRaw : null,
    hours: customHours ? truncate(String(formData.get("hours") ?? ""), 2000) || null : null,
    active: formData.get("active") === "on",
  };

  const nameChanged = !existing || existing.name.fr !== name;
  const descriptionChanged = (existing?.description?.fr ?? "") !== description;

  let offerId: number;
  if (existing) {
    await db
      .update(bookingOffers)
      .set({
        ...values,
        ...(nameChanged ? { name: { fr: name } } : {}),
        ...(descriptionChanged ? { description: description ? { fr: description } : null } : {}),
      })
      .where(eq(bookingOffers.id, existing.id));
    offerId = existing.id;
  } else {
    const count = (await getOffers(est.id)).length;
    const [created] = await db
      .insert(bookingOffers)
      .values({ ...values, establishmentId: est.id, name: { fr: name }, description: description ? { fr: description } : null, order: count })
      .returning();
    offerId = created.id;
  }

  waitUntil(translateOffer(offerId, nameChanged ? name : null, descriptionChanged && description ? description : null));

  // No active offer left → the link would be empty; switch bookings off.
  const remaining = (await getOffers(est.id)).filter((o) => o.active);
  if (remaining.length === 0 && est.bookingEnabled) {
    await db.update(establishments).set({ bookingEnabled: false }).where(eq(establishments.id, est.id));
  }

  revalidatePath("/", "layout");
  redirect(`${settingsPath(locale, est.id)}&saved=1`);
}

export async function deleteOffer(offerId: number, locale: string) {
  const offer = await getOfferById(offerId);
  if (!offer) return;
  const { est } = await requireOwnEstablishment(offer.establishmentId);
  const db = getDb();
  await db.delete(bookingOffers).where(eq(bookingOffers.id, offer.id));
  const remaining = (await getOffers(est.id)).filter((o) => o.active);
  if (remaining.length === 0 && est.bookingEnabled) {
    await db.update(establishments).set({ bookingEnabled: false }).where(eq(establishments.id, est.id));
  }
  revalidatePath("/", "layout");
  redirect(settingsPath(locale, est.id));
}

// Confirm / decline a pending request, or cancel a confirmed one. The
// customer gets an e-mail in their language, with the pro's message if any.
export async function respondToBooking(formData: FormData) {
  const professional = await requireProfessional();
  const booking = await getBookingById(Number(formData.get("id")));
  if (!booking || booking.professionalId !== professional.id) throw new Error("Forbidden");

  const action = String(formData.get("action"));
  const proMessage = field(formData, "proMessage", 1000) || null;
  const pendingAndAlive = booking.status === "pending" && booking.expiresAt > new Date();

  let status: "confirmed" | "declined" | "cancelled";
  if (action === "confirm" && pendingAndAlive) status = "confirmed";
  else if (action === "decline" && pendingAndAlive) status = "declined";
  else if (action === "cancel" && booking.status === "confirmed") status = "cancelled";
  else return;

  const [updated] = await getDb()
    .update(bookings)
    .set({
      status,
      proMessage,
      respondedAt: new Date(),
      ...(status === "cancelled" ? { cancelledBy: "pro" } : {}),
    })
    .where(and(eq(bookings.id, booking.id), eq(bookings.status, booking.status)))
    .returning();
  if (!updated) return;

  waitUntil(bookingEmailContext(updated).then((ctx) => sendBookingCustomerEmail(status, ctx)));
  revalidatePath("/", "layout");
}

