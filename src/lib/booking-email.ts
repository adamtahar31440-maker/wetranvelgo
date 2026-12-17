import { Resend } from "resend";
import { BookingEmail } from "@/components/emails/booking-email";
import { bookingEmailT, bookingPageT, RTL_LOCALES } from "@/lib/booking-i18n";
import { formatBookingDate, SITE_URL } from "@/lib/booking-utils";
import type { BookingRow } from "@/lib/bookings";

const FROM = "WeTravelGo <contact@wetravelgo.com>";
const DASHBOARD_URL = `${SITE_URL}/fr/pro/dashboard/reservations`;

let _client: Resend | null = null;
function getClient() {
  if (!_client) _client = new Resend(process.env.RESEND_API_KEY);
  return _client;
}

export type BookingEmailContext = {
  booking: BookingRow;
  businessName: string;
  // Offer/event title in the customer's language (falls back to the stored one).
  itemTitleForCustomer?: string;
  // Car/scooter rental: "pick-up / return" instead of "arrival / departure".
  rental?: boolean;
};

export function bookingStatusUrl(token: string) {
  return `${SITE_URL}/reservation/${token}`;
}

function detailRows(b: BookingRow, locale: string, rental?: boolean): [string, string][] {
  const t = bookingPageT(locale);
  const rows: [string, string][] = [];
  if (b.kind === "stay" && b.date && b.endDate) {
    rows.push([rental ? t("pickup") : t("arrival"), formatBookingDate(b.date, locale)]);
    rows.push([rental ? t("return") : t("departure"), formatBookingDate(b.endDate, locale)]);
  } else if (b.date) {
    rows.push([b.kind === "event" ? t("eventDate") : t("date"), formatBookingDate(b.date, locale)]);
    if (b.time) rows.push([t("time"), b.time]);
  }
  rows.push([t("guests"), t("people", { count: b.guests })]);
  return rows;
}

// Failures are logged, never thrown: the booking itself is already saved.
async function send(to: string, subject: string, react: ReturnType<typeof BookingEmail>) {
  try {
    const { error } = await getClient().emails.send({ from: FROM, to, subject, react });
    if (error) throw error;
  } catch (err) {
    console.error("Failed to send booking email to", to, err);
  }
}

// ---- To the customer, in their language ----

export type CustomerEmailKind = "received" | "confirmed" | "declined" | "cancelled" | "expired";

export async function sendBookingCustomerEmail(kind: CustomerEmailKind, ctx: BookingEmailContext) {
  const { booking: b, businessName } = ctx;
  const t = bookingEmailT(b.locale);
  const vars = { name: businessName, customer: b.customerName };
  const showReply = (kind === "confirmed" || kind === "declined" || kind === "cancelled") && b.proMessage;
  await send(
    b.customerEmail,
    t(`${kind}Subject`, vars),
    BookingEmail({
      previewText: t(`${kind}Body`, vars),
      heading: t(`${kind}Title`),
      intro: t(`${kind}Body`, vars),
      itemTitle: ctx.itemTitleForCustomer ?? b.itemTitle,
      details: detailRows(b, b.locale, ctx.rental),
      quote: showReply ? { label: t("messageFrom", { name: businessName }), text: b.proMessage! } : null,
      buttonLabel: t("viewBooking"),
      buttonUrl: bookingStatusUrl(b.token),
      footnote: t("footer"),
      dir: RTL_LOCALES.includes(b.locale) ? "rtl" : "ltr",
    })
  );
}

// ---- To the pro, in French like the other pro e-mails ----

const SOURCE_LABELS: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  qr: "QR code",
  site: "fiche WeTravelGo",
};

export async function sendBookingProEmail(
  kind: "new" | "reminder" | "customerCancelled",
  to: string,
  ctx: BookingEmailContext
) {
  const { booking: b, businessName } = ctx;
  const details = detailRows(b, "fr", ctx.rental);
  details.push(["Client", `${b.customerName} — ${b.customerPhone} — ${b.customerEmail}`]);
  if (b.source) details.push(["Provenance", SOURCE_LABELS[b.source] ?? "autre"]);

  const texts = {
    new: {
      subject: `Nouvelle demande de réservation — ${b.itemTitle}, ${b.guests} pers.`,
      heading: "Nouvelle demande de réservation 📅",
      intro: `${b.customerName} souhaite réserver chez ${businessName}. Confirmez ou refusez depuis votre tableau de bord : le client sera prévenu par e-mail.`,
    },
    reminder: {
      subject: `Rappel : une demande de réservation attend votre réponse`,
      heading: "Une demande attend votre réponse ⏳",
      intro: `${b.customerName} attend toujours votre réponse. Sans réponse, la demande sera annulée automatiquement et les places libérées.`,
    },
    customerCancelled: {
      subject: `Réservation annulée par le client — ${b.itemTitle}`,
      heading: "Réservation annulée par le client",
      intro: `${b.customerName} a annulé sa réservation chez ${businessName}. Les places sont de nouveau disponibles.`,
    },
  }[kind];

  await send(
    to,
    texts.subject,
    BookingEmail({
      previewText: texts.intro,
      heading: texts.heading,
      intro: texts.intro,
      itemTitle: b.itemTitle,
      details,
      quote: b.message ? { label: "Message du client :", text: b.message } : null,
      buttonLabel: kind === "customerCancelled" ? "Voir mes réservations" : "Répondre à la demande",
      buttonUrl: DASHBOARD_URL,
    })
  );
}
