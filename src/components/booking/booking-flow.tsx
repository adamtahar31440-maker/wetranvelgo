"use client";

import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CalendarDays, CheckCircle2, ChevronLeft, Loader2, Minus, Plus, Users } from "lucide-react";
import {
  getBookableTimes,
  getUnavailableNights,
  submitBooking,
  type SlotTimes,
  type SubmitBookingState,
} from "@/lib/booking-actions";
import { addDays, nightsBetween, weekdayIndex } from "@/lib/booking-utils";
import { cn } from "@/lib/utils";

export type FlowOffer = {
  id: number;
  kind: "slot" | "stay";
  name: string;
  description: string | null;
  // Already formatted for the customer ("450 MAD / nuit"), null = no price
  // shown (always the case for a table).
  priceLabel: string | null;
  durationLabel: string | null;
  // Stays: "pick-up / return" + days instead of "arrival / departure" + nights.
  rental: boolean;
  maxGuests: number;
  // Monday-first: does this offer have any bookable time on that weekday?
  openWeekdays: boolean[];
};

export type FlowEvent = {
  slug: string;
  title: string;
  dateLabel: string;
  placesLeft: number | null;
  maxGuests: number;
};

type Window = {
  today: string;
  earliestDate: string;
  lastDate: string;
  vacationStart: string | null;
  vacationEnd: string | null;
};

const inputClass =
  "w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-base outline-none focus:border-ocean-dark sm:text-sm";
const labelClass = "mb-1.5 block text-sm font-semibold text-ocean-dark";
const DATE_CHIPS = 30;

export function BookingFlow({
  businessName,
  offers,
  event,
  window: win,
  locale,
  contactHref,
}: {
  businessName: string;
  offers?: FlowOffer[];
  event?: FlowEvent;
  window: Window;
  locale: string;
  contactHref: string | null;
}) {
  const t = useTranslations("bookingPage");
  const [offerId, setOfferId] = useState<number | null>(offers && offers.length === 1 ? offers[0].id : null);
  const offer = offers?.find((o) => o.id === offerId) ?? null;
  const [state, formAction, pending] = useActionState<SubmitBookingState, FormData>(submitBooking, { ok: false });
  const [startedAt] = useState(() => Date.now());
  const [guests, setGuests] = useState(2);

  if (state.ok && state.token) {
    return (
      <div className="rounded-3xl bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold text-ocean-dark">{t("sentTitle")}</h2>
        <p className="mt-2 text-sm text-foreground/70">{t("sentBody", { name: businessName, email: state.email ?? "" })}</p>
        <a
          href={`/reservation/${state.token}?lang=${locale}`}
          className="mt-5 inline-block rounded-full bg-ocean-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-ocean"
        >
          {t("followRequest")}
        </a>
      </div>
    );
  }

  // Several offers and none picked yet: the customer chooses first.
  if (offers && !offer) {
    return (
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-ocean-dark">{t("chooseOffer")}</h2>
        {offers.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setOfferId(o.id)}
            className="block w-full rounded-2xl border border-black/5 bg-white p-4 text-start shadow-sm transition hover:border-ocean-dark/40"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="font-semibold text-ocean-dark">{o.name}</span>
              {o.priceLabel && <span className="shrink-0 text-sm font-semibold text-terracotta">{o.priceLabel}</span>}
            </div>
            {o.durationLabel && <p className="mt-0.5 text-xs text-foreground/50">{o.durationLabel}</p>}
            {o.description && <p className="mt-1 text-sm text-foreground/60">{o.description}</p>}
          </button>
        ))}
      </div>
    );
  }

  const maxGuests = event ? event.maxGuests : offer!.maxGuests;
  const partySize = Math.min(guests, maxGuests);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="startedAt" value={startedAt} />
      {offer && <input type="hidden" name="offerId" value={offer.id} />}
      {event && <input type="hidden" name="eventSlug" value={event.slug} />}
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {offer && (
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div className="min-w-0">
            <p className="font-semibold text-ocean-dark">{offer.name}</p>
            {offer.description && <p className="mt-0.5 text-sm text-foreground/60">{offer.description}</p>}
            {offer.durationLabel && <p className="mt-0.5 text-xs text-foreground/50">{offer.durationLabel}</p>}
            {offer.priceLabel && (
              <p className="mt-1 text-sm text-terracotta">
                {offer.priceLabel} · <span className="text-foreground/50">{t("indicativePrice")}</span>
              </p>
            )}
          </div>
          {offers!.length > 1 && (
            <button
              type="button"
              onClick={() => setOfferId(null)}
              className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-azur hover:underline"
            >
              <ChevronLeft size={16} className="rtl:rotate-180" /> {t("change")}
            </button>
          )}
        </div>
      )}

      {event && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="font-semibold text-ocean-dark">{event.title}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-foreground/70">
            <CalendarDays size={15} aria-hidden /> {event.dateLabel}
          </p>
          {event.placesLeft != null && event.placesLeft <= 20 && (
            <p className="mt-1 text-sm font-medium text-terracotta">{t("eventPlacesLeft", { count: event.placesLeft })}</p>
          )}
        </div>
      )}

      <GuestsStepper guests={partySize} setGuests={setGuests} max={maxGuests} contactHref={contactHref} />

      {offer?.kind === "slot" && <SlotPicker key={offer.id} offer={offer} win={win} guests={partySize} locale={locale} />}
      {offer?.kind === "stay" && <StayPicker key={offer.id} offer={offer} win={win} rental={offer.rental} locale={locale} />}

      <fieldset className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
        <legend className="sr-only">{t("yourDetails")}</legend>
        <p className="text-base font-semibold text-ocean-dark">{t("yourDetails")}</p>
        <div>
          <label className={labelClass} htmlFor="bk-name">{t("name")}</label>
          <input id="bk-name" name="name" required maxLength={160} autoComplete="name" className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="bk-phone">{t("phone")}</label>
          <input id="bk-phone" name="phone" type="tel" required maxLength={64} autoComplete="tel" dir="ltr" className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="bk-email">{t("email")}</label>
          <input id="bk-email" name="email" type="email" required maxLength={255} autoComplete="email" dir="ltr" className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="bk-message">{t("message")}</label>
          <textarea
            id="bk-message"
            name="message"
            rows={3}
            maxLength={1000}
            placeholder={t("messagePlaceholder")}
            className={inputClass}
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-foreground/70">
          <input type="checkbox" name="consent" required className="mt-1" />
          <span>{t("consent", { name: businessName })}</span>
        </label>
      </fieldset>

      {state.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {t(state.error as "errorGeneric")}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-terracotta px-6 py-3.5 text-base font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-60"
        >
          {pending && <Loader2 size={18} className="animate-spin" />}
          {pending ? t("submitting") : t("submit")}
        </button>
        <p className="mt-2 text-center text-xs text-foreground/50">{t("noPayment")}</p>
      </div>
    </form>
  );
}

function GuestsStepper({
  guests,
  setGuests,
  max,
  contactHref,
}: {
  guests: number;
  setGuests: (fn: (g: number) => number) => void;
  max: number;
  contactHref: string | null;
}) {
  const t = useTranslations("bookingPage");
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className={labelClass}>
        <Users size={16} className="me-1.5 inline" aria-hidden />
        {t("guests")}
      </p>
      <input type="hidden" name="guests" value={guests} />
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label="-"
          onClick={() => setGuests((g) => Math.max(1, Math.min(g, max) - 1))}
          disabled={guests <= 1}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 text-ocean-dark disabled:opacity-30"
        >
          <Minus size={18} />
        </button>
        <span className="min-w-[5rem] text-center text-lg font-semibold text-ocean-dark">{t("people", { count: guests })}</span>
        <button
          type="button"
          aria-label="+"
          onClick={() => setGuests((g) => Math.min(max, g + 1))}
          disabled={guests >= max}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 text-ocean-dark disabled:opacity-30"
        >
          <Plus size={18} />
        </button>
      </div>
      {guests >= max && (
        <p className="mt-2 text-xs text-foreground/60">
          {t("guestsMaxHint", { max })}{" "}
          {contactHref && (
            <a href={contactHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-azur hover:underline">
              {t("contactForGroups")}
            </a>
          )}
        </p>
      )}
    </div>
  );
}

function inVacation(start: string, win: Window, last = start) {
  return !!win.vacationStart && !!win.vacationEnd && start <= win.vacationEnd && last >= win.vacationStart;
}

function SlotPicker({ offer, win, guests, locale }: { offer: FlowOffer; win: Window; guests: number; locale: string }) {
  const t = useTranslations("bookingPage");
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [slots, setSlots] = useState<SlotTimes | null>(null);
  const [loading, startLoading] = useTransition();

  const days = useMemo(() => {
    const out: { date: string; disabled: boolean }[] = [];
    for (let i = 0; i < DATE_CHIPS; i++) {
      const d = addDays(win.today, i);
      if (d > win.lastDate) break;
      if (d < win.earliestDate) continue;
      out.push({ date: d, disabled: !offer.openWeekdays[weekdayIndex(d)] || inVacation(d, win) });
    }
    return out;
  }, [offer, win]);

  function pickDate(d: string) {
    setDate(d);
    setTime(null);
    setSlots(null);
    startLoading(async () => setSlots(await getBookableTimes(offer.id, d)));
  }

  const chip = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, day));
    return {
      weekday: new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "short" }).format(dt),
      day: String(day),
      month: new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "short" }).format(dt),
    };
  };

  return (
    <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <input type="hidden" name="date" value={date ?? ""} />
      <input type="hidden" name="time" value={time ?? ""} />
      <div>
        <p className={labelClass}>{t("date")}</p>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {days.map(({ date: d, disabled }) => {
            const c = chip(d);
            return (
              <button
                key={d}
                type="button"
                disabled={disabled}
                onClick={() => pickDate(d)}
                className={cn(
                  "flex w-16 shrink-0 flex-col items-center rounded-xl border px-2 py-2 text-xs transition",
                  d === date ? "border-ocean-dark bg-ocean-dark text-white" : "border-black/10 text-foreground/80",
                  disabled && "cursor-not-allowed opacity-30 line-through"
                )}
              >
                <span className="capitalize">{c.weekday}</span>
                <span className="text-lg font-semibold">{c.day}</span>
                <span className="capitalize">{c.month}</span>
              </button>
            );
          })}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-foreground/70">
          <span className="shrink-0">{t("otherDate")}</span>
          <input
            type="date"
            min={win.earliestDate}
            max={win.lastDate}
            value={date ?? ""}
            onChange={(e) => e.target.value && pickDate(e.target.value)}
            className="rounded-lg border border-black/10 px-2 py-1.5 text-sm"
          />
        </label>
      </div>

      <div>
        <p className={labelClass}>{t("time")}</p>
        {!date ? (
          <p className="text-sm text-foreground/50">{t("pickDateFirst")}</p>
        ) : loading || !slots ? (
          <p className="flex items-center gap-2 text-sm text-foreground/50">
            <Loader2 size={16} className="animate-spin" /> {t("loadingTimes")}
          </p>
        ) : slots.closed ? (
          <p className="text-sm font-medium text-red-700">{t("closedThatDay")}</p>
        ) : slots.times.length === 0 ? (
          <p className="text-sm font-medium text-red-700">{t("noTimesLeft")}</p>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {slots.times.map((s) => {
              const full = s.remaining != null && s.remaining < guests;
              return (
                <button
                  key={s.time}
                  type="button"
                  disabled={full}
                  onClick={() => setTime(s.time)}
                  className={cn(
                    "flex flex-col items-center rounded-xl border px-1 py-2 text-sm font-semibold transition",
                    s.time === time ? "border-ocean-dark bg-ocean-dark text-white" : "border-black/10 text-ocean-dark",
                    full && "cursor-not-allowed border-transparent bg-black/5 text-foreground/40"
                  )}
                >
                  <span dir="ltr">{s.time}</span>
                  {full ? (
                    <span className="text-[10px] font-medium">{t("full")}</span>
                  ) : (
                    s.remaining != null &&
                    s.remaining <= 10 && (
                      <span className={cn("text-[10px] font-medium", s.time === time ? "text-white/80" : "text-terracotta")}>
                        {t("placesLeft", { count: s.remaining })}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function StayPicker({ offer, win, rental, locale }: { offer: FlowOffer; win: Window; rental: boolean; locale: string }) {
  const t = useTranslations("bookingPage");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [full, setFull] = useState<string[] | null>(null);
  const [checking, startChecking] = useTransition();
  const valid = !!start && !!end && end > start;

  useEffect(() => {
    if (!valid) return;
    startChecking(async () => setFull(await getUnavailableNights(offer.id, start, end)));
  }, [offer.id, start, end, valid]);

  const fmt = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(Date.UTC(y, m - 1, day)));
  };
  const count = valid ? nightsBetween(start, end) : 0;

  return (
    <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass} htmlFor="bk-start">{rental ? t("pickup") : t("arrival")}</label>
          <input
            id="bk-start"
            type="date"
            name="date"
            required
            min={win.earliestDate}
            max={win.lastDate}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setFull(null);
              if (end && e.target.value >= end) setEnd("");
            }}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="bk-end">{rental ? t("return") : t("departure")}</label>
          <input
            id="bk-end"
            type="date"
            name="endDate"
            required
            min={start ? addDays(start, 1) : addDays(win.earliestDate, 1)}
            max={start ? addDays(start, 60) : undefined}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setFull(null);
            }}
            className={inputClass}
          />
        </div>
      </div>
      {valid && (
        <p className="text-sm">
          <span className="font-semibold text-ocean-dark">{rental ? t("days", { count }) : t("nights", { count })}</span>
          {" · "}
          {checking || !full ? (
            <span className="text-foreground/50">{t("checking")}</span>
          ) : full.length === 0 && !inVacation(start, win, addDays(end, -1)) ? (
            <span className="font-medium text-green-700">{t("available")}</span>
          ) : (
            <span className="font-medium text-red-700">
              {t("unavailableDates", { dates: (full.length ? full : [start]).map(fmt).join(", ") })}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
