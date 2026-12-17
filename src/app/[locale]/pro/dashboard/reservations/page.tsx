import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, Clock, MessageSquare, Phone, Settings } from "lucide-react";
import { safeCurrentUser } from "@/lib/auth";
import { getProfessionalByClerkId, getEstablishmentsByProfessionalId } from "@/lib/admin-data";
import { getBookingSourceStats, getBookingsByProfessional, type BookingRow } from "@/lib/bookings";
import { respondToBooking } from "@/lib/booking-actions";
import { sweepStaleBookings } from "@/lib/booking-sweep";
import { establishmentBookingUrl, formatBookingDate, nightsBetween, nowLocal } from "@/lib/booking-utils";
import { ShareLinkCard } from "@/components/booking/share-link-card";
import { ConfirmSubmitButton } from "@/components/admin/confirm-button";
import { cn } from "@/lib/utils";

const TABS = ["pending", "today", "upcoming", "history"] as const;
type Tab = (typeof TABS)[number];

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  confirmed: "bg-green-100 text-green-700",
  declined: "bg-red-100 text-red-700",
  cancelled: "bg-black/5 text-foreground/60",
  expired: "bg-black/5 text-foreground/60",
};

function effectiveStatus(b: BookingRow) {
  return b.status === "pending" && b.expiresAt < new Date() ? "expired" : b.status;
}

// Last day a booking occupies (stays end the morning of endDate).
function lastDay(b: BookingRow) {
  if (b.kind === "stay" && b.endDate) return b.endDate;
  return b.date ?? "";
}

function sortKey(b: BookingRow) {
  return `${b.date ?? ""} ${b.time ?? "00:00"}`;
}

export default async function ProBookingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string; filter?: string }>;
}) {
  const { locale } = await params;
  const { tab: tabParam, filter = "all" } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("booking");

  const user = await safeCurrentUser();
  const professional = user ? await getProfessionalByClerkId(user.id) : null;
  if (!professional) redirect(`/${locale}/pro/dashboard`);

  // Expire unanswered requests / send reminders before showing the list.
  await sweepStaleBookings({ professionalId: professional.id });

  const [all, myEstablishments, stats] = await Promise.all([
    getBookingsByProfessional(professional.id),
    getEstablishmentsByProfessionalId(professional.id),
    getBookingSourceStats(professional.id),
  ]);
  const enabled = myEstablishments.filter((e) => e.bookingEnabled);
  const establishmentName = new Map(myEstablishments.map((e) => [e.id, e.name.fr]));
  const today = nowLocal().date;

  const filtered = all.filter((b) =>
    filter === "all" ? true : filter === "events" ? b.kind === "event" : b.kind !== "event" && String(b.establishmentId) === filter
  );
  const active = (b: BookingRow) => ["pending", "confirmed"].includes(effectiveStatus(b));
  const lists: Record<Tab, BookingRow[]> = {
    pending: filtered.filter((b) => effectiveStatus(b) === "pending").sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    today: filtered
      .filter((b) => active(b) && b.date && (b.kind === "stay" ? b.date <= today && lastDay(b) > today : b.date === today))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    upcoming: filtered
      .filter((b) => active(b) && b.date && b.date > today)
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    history: filtered.filter((b) => !active(b) || (b.date && lastDay(b) < today)),
  };
  const tab: Tab = (TABS as readonly string[]).includes(tabParam ?? "")
    ? (tabParam as Tab)
    : lists.pending.length > 0
      ? "pending"
      : "today";
  const tabLabel: Record<Tab, string> = {
    pending: t("tabPending"),
    today: t("tabToday"),
    upcoming: t("tabUpcoming"),
    history: t("tabHistory"),
  };
  const statusLabel: Record<string, string> = {
    pending: t("statusPending"),
    confirmed: t("statusConfirmed"),
    declined: t("statusDeclined"),
    cancelled: t("statusCancelled"),
    expired: t("statusExpired"),
  };
  const sourceLabel: Record<string, string> = {
    instagram: t("sourceInstagram"),
    facebook: t("sourceFacebook"),
    tiktok: t("sourceTiktok"),
    whatsapp: t("sourceWhatsapp"),
    qr: t("sourceQr"),
    site: t("sourceSite"),
    other: t("sourceOther"),
  };
  const statsTotal = stats.reduce((sum, s) => sum + s.n, 0);
  const href = (next: { tab?: string; filter?: string }) =>
    `/${locale}/pro/dashboard/reservations?tab=${next.tab ?? tab}&filter=${next.filter ?? filter}`;

  return (
    <div className="space-y-6">
      <Link href={`/${locale}/pro/dashboard`} className="inline-flex items-center gap-1.5 text-sm font-medium text-azur hover:underline">
        <ArrowLeft size={16} className="rtl:rotate-180" /> {t("back")}
      </Link>
      <h1 className="text-2xl font-semibold text-ocean-dark">{t("pageTitle")}</h1>

      {enabled.length === 0 && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{t("notEnabled")}</p>
      )}

      {enabled.map((e) => (
        <div key={e.id} className="space-y-2">
          <ShareLinkCard
            url={establishmentBookingUrl(e.slug)}
            title={`${t("linkTitle")} — ${e.name.fr}`}
            inactiveNote={e.status !== "active" ? t("linkInactive") : null}
            qrFileName={`reservation-${e.slug}`}
          />
          <Link
            href={`/${locale}/pro/dashboard/reservations/reglages?establishment=${e.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ocean-dark hover:underline"
          >
            <Settings size={15} /> {t("settings")}
          </Link>
        </div>
      ))}

      {statsTotal > 0 && (
        <section className="rounded-2xl border border-black/5 bg-white p-4">
          <p className="text-sm font-semibold text-ocean-dark">{t("statsTitle")}</p>
          <ul className="mt-3 space-y-2">
            {[...stats]
              .sort((a, b) => b.n - a.n)
              .map((s) => (
                <li key={s.source ?? "other"} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 text-foreground/70">{sourceLabel[s.source ?? "other"] ?? sourceLabel.other}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-black/5">
                    <span className="block h-full rounded-full bg-terracotta" style={{ width: `${(s.n / statsTotal) * 100}%` }} />
                  </span>
                  <span className="w-8 text-end font-semibold text-ocean-dark">{s.n}</span>
                </li>
              ))}
          </ul>
        </section>
      )}

      {(myEstablishments.length > 1 || all.some((b) => b.kind === "event")) && (
        <div className="flex flex-wrap gap-2">
          {[
            { key: "all", label: t("allBusinesses") },
            ...myEstablishments.filter((e) => e.bookingEnabled || all.some((b) => b.establishmentId === e.id)).map((e) => ({ key: String(e.id), label: e.name.fr })),
            ...(all.some((b) => b.kind === "event") ? [{ key: "events", label: t("events") }] : []),
          ].map((f) => (
            <Link
              key={f.key}
              href={href({ filter: f.key })}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                filter === f.key ? "bg-ocean-dark text-white" : "border border-black/10 text-foreground/70 hover:bg-black/5"
              )}
            >
              {f.label}
            </Link>
          ))}
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto border-b border-black/10">
        {TABS.map((key) => (
          <Link
            key={key}
            href={href({ tab: key })}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold",
              tab === key ? "border-terracotta text-ocean-dark" : "border-transparent text-foreground/50 hover:text-foreground/80"
            )}
          >
            {tabLabel[key]}
            {key !== "history" && lists[key].length > 0 && (
              <span className="ms-1.5 rounded-full bg-terracotta/10 px-1.5 text-xs text-terracotta">{lists[key].length}</span>
            )}
          </Link>
        ))}
      </div>

      {lists[tab].length === 0 ? (
        <p className="rounded-2xl border border-black/5 bg-white p-8 text-center text-sm text-foreground/60">{t("noBookings")}</p>
      ) : (
        <ul className="space-y-3">
          {lists[tab].slice(0, 200).map((b) => {
            const status = effectiveStatus(b);
            const place = b.kind === "event" ? t("events") : establishmentName.get(b.establishmentId ?? 0);
            return (
              <li key={b.id} className="rounded-2xl border border-black/5 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ocean-dark">{b.itemTitle}</p>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_STYLES[status])}>
                        {b.status === "cancelled" && b.cancelledBy === "customer" ? t("cancelledByCustomer") : statusLabel[status]}
                      </span>
                    </div>
                    {place && myEstablishments.length > 1 && <p className="text-xs text-foreground/50">{place}</p>}
                  </div>
                  <p className="text-sm font-semibold text-terracotta">{t("people", { count: b.guests })}</p>
                </div>

                <p className="mt-2 text-sm text-foreground/80">
                  {b.date && formatBookingDate(b.date, locale)}
                  {b.time && <span className="font-semibold"> · {b.time}</span>}
                  {b.kind === "stay" && b.date && b.endDate && (
                    <>
                      {" → "}
                      {formatBookingDate(b.endDate, locale)} ({t("nights", { count: nightsBetween(b.date, b.endDate) })})
                    </>
                  )}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium text-foreground/80">{b.customerName}</span>
                  <a href={`tel:${b.customerPhone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 text-azur hover:underline" dir="ltr">
                    <Phone size={13} /> {b.customerPhone}
                  </a>
                  <a
                    href={`https://wa.me/${b.customerPhone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-azur hover:underline"
                  >
                    WhatsApp
                  </a>
                  <a href={`mailto:${b.customerEmail}`} className="text-azur hover:underline">
                    {b.customerEmail}
                  </a>
                </div>

                {b.message && (
                  <div className="mt-3 rounded-xl bg-sand/40 px-3 py-2 text-sm">
                    <p className="flex items-center gap-1 text-xs font-semibold text-foreground/50">
                      <MessageSquare size={12} /> {t("customerMessage")}
                    </p>
                    <p className="mt-0.5 whitespace-pre-line text-foreground/80">{b.message}</p>
                  </div>
                )}
                {b.proMessage && <p className="mt-2 text-xs text-foreground/60">{t("yourReply", { message: b.proMessage })}</p>}

                <p className="mt-2 text-xs text-foreground/40">
                  {t("receivedAt", {
                    date: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(b.createdAt ?? new Date()),
                  })}
                  {b.source && <> · {t("source", { source: sourceLabel[b.source] ?? sourceLabel.other })}</>}
                </p>

                {status === "pending" && (
                  <form action={respondToBooking} className="mt-3 space-y-2 border-t border-black/5 pt-3">
                    <input type="hidden" name="id" value={b.id} />
                    <p className="flex items-center gap-1 text-xs text-amber-700">
                      <Clock size={12} />
                      {t("expiresAt", {
                        date: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(b.expiresAt),
                      })}
                    </p>
                    <textarea
                      name="proMessage"
                      rows={2}
                      maxLength={1000}
                      placeholder={t("replyPlaceholder")}
                      className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-ocean-dark"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        name="action"
                        value="confirm"
                        className="rounded-full bg-green-600 px-5 py-2 text-sm font-semibold text-white hover:bg-green-700"
                      >
                        {t("confirm")}
                      </button>
                      <button
                        type="submit"
                        name="action"
                        value="decline"
                        className="rounded-full border border-red-200 px-5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                      >
                        {t("decline")}
                      </button>
                    </div>
                  </form>
                )}

                {status === "confirmed" && lastDay(b) >= today && (
                  <form action={respondToBooking} className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/5 pt-3">
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="action" value="cancel" />
                    <input
                      name="proMessage"
                      maxLength={1000}
                      placeholder={t("replyPlaceholder")}
                      className="min-w-0 flex-1 rounded-lg border border-black/10 px-3 py-1.5 text-sm outline-none focus:border-ocean-dark"
                    />
                    <ConfirmSubmitButton confirmText={t("cancelConfirm")} className="text-sm font-medium text-red-600 hover:underline">
                      {t("cancelBooking")}
                    </ConfirmSubmitButton>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
