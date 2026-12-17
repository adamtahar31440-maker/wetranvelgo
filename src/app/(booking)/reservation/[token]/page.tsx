import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { establishments } from "@/db/schema";
import { getBookingByToken } from "@/lib/bookings";
import { cancelBookingByToken } from "@/lib/booking-actions";
import { bookingEmailContext } from "@/lib/booking-sweep";
import { formatBookingDate, nowLocal } from "@/lib/booking-utils";
import { bookingPageT, detectLocale } from "@/lib/booking-i18n";
import { BookingShell } from "@/components/booking/booking-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-button";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-green-100 text-green-800",
  declined: "bg-red-100 text-red-800",
  cancelled: "bg-black/5 text-foreground/70",
  expired: "bg-black/5 text-foreground/70",
};

// The customer's own page for one request (link in every booking e-mail):
// status, the pro's reply, and a cancel button. The token is the only key.
export default async function BookingStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  const booking = await getBookingByToken(token);
  if (!booking) notFound();

  const locale = detectLocale((await headers()).get("accept-language"), lang ?? booking.locale);
  const t = bookingPageT(locale);
  const ctx = await bookingEmailContext(booking);
  const est = booking.establishmentId
    ? (await getDb().select().from(establishments).where(eq(establishments.id, booking.establishmentId)))[0] ?? null
    : null;

  // An unanswered request past its deadline is effectively expired even if
  // the sweep hasn't marked it yet.
  const status = booking.status === "pending" && booking.expiresAt < new Date() ? "expired" : booking.status;
  const statusLabel = {
    pending: t("statusPending"),
    confirmed: t("statusConfirmed"),
    declined: t("statusDeclined"),
    cancelled: t("statusCancelled"),
    expired: t("statusExpired"),
  }[status];
  const canCancel = (status === "pending" || status === "confirmed") && (!booking.date || booking.date >= nowLocal().date);

  const rows: [string, string][] = [];
  if (booking.kind === "stay" && booking.date && booking.endDate) {
    rows.push([ctx.rental ? t("pickup") : t("arrival"), formatBookingDate(booking.date, locale)]);
    rows.push([ctx.rental ? t("return") : t("departure"), formatBookingDate(booking.endDate, locale)]);
  } else if (booking.date) {
    rows.push([booking.kind === "event" ? t("eventDate") : t("date"), formatBookingDate(booking.date, locale)]);
    if (booking.time) rows.push([t("time"), booking.time]);
  }
  rows.push([t("guests"), t("people", { count: booking.guests })]);

  const contactHref = est?.whatsapp
    ? `https://wa.me/${est.whatsapp.replace(/\D/g, "")}`
    : est?.phone
      ? `tel:${est.phone.replace(/\s+/g, "")}`
      : null;

  return (
    <BookingShell
      locale={locale}
      title={ctx.businessName}
      subtitle={t("statusTitle")}
      photo={est?.menuPhoto ?? est?.images?.[0] ?? null}
      labels={{ viewProfile: t("viewProfile"), poweredBy: t("poweredBy") }}
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-semibold", STATUS_STYLES[status])}>
            {statusLabel}
          </span>
          <p className="mt-3 text-lg font-semibold text-ocean-dark">{ctx.itemTitleForCustomer ?? booking.itemTitle}</p>
          <dl className="mt-2 space-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="text-foreground/50">{label} :</dt>
                <dd className="text-foreground/80">{value}</dd>
              </div>
            ))}
          </dl>
          {status === "pending" && <p className="mt-3 text-sm text-foreground/60">{t("statusPendingBody")}</p>}
          {status === "expired" && <p className="mt-3 text-sm text-foreground/60">{t("statusExpiredBody")}</p>}
          {booking.status === "cancelled" && booking.cancelledBy === "customer" && (
            <p className="mt-3 text-sm text-foreground/60">{t("cancelledByYou")}</p>
          )}
        </div>

        {booking.proMessage && (
          <div className="rounded-2xl border-s-4 border-terracotta bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-foreground/50">{t("replyFrom", { name: ctx.businessName })}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground/80">{booking.proMessage}</p>
          </div>
        )}
        {booking.message && (
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold text-foreground/50">{t("yourMessage")}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground/80">{booking.message}</p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {contactHref && (
            <a
              href={contactHref}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-ocean-dark px-5 py-3 text-center text-sm font-semibold text-white hover:bg-ocean"
            >
              {t("contact")}
            </a>
          )}
          {canCancel && (
            <form action={cancelBookingByToken.bind(null, booking.token)}>
              <ConfirmSubmitButton
                confirmText={t("cancelConfirm")}
                className="w-full rounded-full border border-red-200 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                {t("cancel")}
              </ConfirmSubmitButton>
            </form>
          )}
        </div>
      </div>
    </BookingShell>
  );
}
