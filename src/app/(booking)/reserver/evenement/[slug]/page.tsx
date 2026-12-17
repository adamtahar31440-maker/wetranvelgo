import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { cities, establishments } from "@/db/schema";
import { getBookableEvent, getEventReservedGuests } from "@/lib/bookings";
import { formatEventRange, EVENTS_SECTION_SLUG } from "@/lib/events";
import { nowLocal } from "@/lib/booking-utils";
import { bookingPageT, detectLocale } from "@/lib/booking-i18n";
import { BookingShell } from "@/components/booking/booking-shell";
import { BookingFlow } from "@/components/booking/booking-flow";

const EVENT_MAX_GUESTS = 20;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await getBookableEvent(slug);
  if (!event) return {};
  return {
    title: `Réserver — ${event.title.fr}`,
    openGraph: { title: `Réserver — ${event.title.fr}`, images: event.coverImage ? [event.coverImage] : undefined },
  };
}

// Own booking link for each event: the date is fixed, the customer only says
// how many seats they want.
export default async function EventBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string; src?: string }>;
}) {
  const { slug } = await params;
  const { lang, src } = await searchParams;
  const event = await getBookableEvent(slug);
  if (!event) notFound();

  const locale = detectLocale((await headers()).get("accept-language"), lang);
  const t = bookingPageT(locale);
  const db = getDb();
  const [[city], est, reserved] = await Promise.all([
    db.select().from(cities).where(eq(cities.id, event.cityId)),
    event.establishmentId
      ? db.select().from(establishments).where(eq(establishments.id, event.establishmentId)).then((r) => r[0] ?? null)
      : Promise.resolve(null),
    getEventReservedGuests(event.id),
  ]);

  const placesLeft = event.bookingCapacity != null ? Math.max(0, event.bookingCapacity - reserved) : null;
  const title = event.title[locale] ?? event.title.fr;
  const organizer = est ? est.name[locale] ?? est.name.fr : title;
  const contactHref = est?.whatsapp
    ? `https://wa.me/${est.whatsapp.replace(/\D/g, "")}`
    : event.phone
      ? `tel:${event.phone.replace(/\s+/g, "")}`
      : null;
  const today = nowLocal().date;

  return (
    <BookingShell
      locale={locale}
      title={organizer}
      subtitle={est ? title : null}
      photo={event.coverImage}
      profileUrl={city ? `/${locale}/${city.slug}/${EVENTS_SECTION_SLUG}/${event.slug}` : null}
      labels={{ viewProfile: t("viewProfile"), poweredBy: t("poweredBy") }}
    >
      {placesLeft === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-center font-medium text-ocean-dark shadow-sm">{t("eventFull")}</p>
      ) : (
        <BookingFlow
          businessName={organizer}
          event={{
            slug: event.slug,
            title,
            dateLabel: formatEventRange(event, locale),
            placesLeft,
            maxGuests: Math.min(EVENT_MAX_GUESTS, placesLeft ?? EVENT_MAX_GUESTS),
          }}
          window={{ today, earliestDate: today, lastDate: today, vacationStart: null, vacationEnd: null }}
          rental={false}
          locale={locale}
          src={src ?? null}
          contactHref={contactHref}
        />
      )}
    </BookingShell>
  );
}
