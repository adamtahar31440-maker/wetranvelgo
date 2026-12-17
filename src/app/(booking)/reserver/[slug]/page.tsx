import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, cities } from "@/db/schema";
import { getActiveOffers, getBookableEstablishment } from "@/lib/bookings";
import {
  addDays,
  earliestBookable,
  nowLocal,
  slotsByWeekday,
} from "@/lib/booking-utils";
import { bookingPageT, detectLocale } from "@/lib/booking-i18n";
import { BookingShell } from "@/components/booking/booking-shell";
import { BookingFlow, type FlowOffer } from "@/components/booking/booking-flow";
import { formatDuration, getTemplate } from "@/lib/booking-templates";

// The one link a business shares on its social networks. With several offers
// (a hotel's rooms, restaurant and hammam) the customer picks one first.
async function load(slug: string) {
  const est = await getBookableEstablishment(slug);
  if (!est) return null;
  const offers = await getActiveOffers(est.id);
  if (offers.length === 0) return null;
  return { est, offers };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return {};
  const name = data.est.name.fr;
  const photo = data.est.images?.[0] ?? data.est.menuPhoto;
  return {
    title: `Réserver — ${name}`,
    description: `Réservez chez ${name} en quelques secondes sur WeTravelGo.`,
    openGraph: {
      title: `Réserver — ${name}`,
      images: photo ? [photo] : undefined,
    },
  };
}

export default async function EstablishmentBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { slug } = await params;
  const { lang } = await searchParams;
  const data = await load(slug);
  if (!data) notFound();
  const { est, offers } = data;

  const locale = detectLocale((await headers()).get("accept-language"), lang);
  const t = bookingPageT(locale);

  const db = getDb();
  const [[category], [city]] = await Promise.all([
    db.select().from(categories).where(eq(categories.id, est.categoryId)),
    db.select().from(cities).where(eq(cities.id, est.cityId)),
  ]);

  const today = nowLocal().date;
  const flowOffers: FlowOffer[] = offers.map((o) => {
    const template = getTemplate(o.template);
    const price = o.priceMad;
    // The template decides if a price is ever shown, and its unit.
    const priceLabel =
      price == null || template.price === "none"
        ? null
        : template.price === "per_person"
          ? t("pricePerPerson", { price })
          : template.price === "per_night"
            ? t("pricePerNight", { price })
            : template.price === "per_day"
              ? t("pricePerDay", { price })
              : t("priceFrom", { price });
    return {
      id: o.id,
      kind: o.kind === "stay" ? "stay" : "slot",
      name: o.name[locale] ?? o.name.fr,
      description: o.description
        ? (o.description[locale] ?? o.description.fr ?? null)
        : null,
      priceLabel,
      durationLabel:
        template.hasDuration && o.durationMinutes
          ? t("durationLabel", { duration: formatDuration(o.durationMinutes) })
          : null,
      rental: template.rental,
      maxGuests: o.maxGuests,
      openWeekdays: slotsByWeekday(
        o.hours ?? est.hours?.fr,
        o.slotInterval,
      ).map((day) => day.length > 0),
    };
  });

  const contactHref = est.whatsapp
    ? `https://wa.me/${est.whatsapp.replace(/\D/g, "")}`
    : est.phone
      ? `tel:${est.phone.replace(/\s+/g, "")}`
      : null;

  return (
    <BookingShell
      locale={locale}
      title={est.name[locale] ?? est.name.fr}
      subtitle={category ? (category.name[locale] ?? category.name.fr) : null}
      photo={est.menuPhoto ?? est.images?.[0] ?? null}
      profileUrl={
        city && category
          ? `/${locale}/${city.slug}/${category.slug}/${est.slug}`
          : null
      }
      labels={{ viewProfile: t("viewProfile"), poweredBy: t("poweredBy") }}
    >
      <BookingFlow
        businessName={est.name[locale] ?? est.name.fr}
        offers={flowOffers}
        window={{
          today,
          earliestDate: earliestBookable(est.bookingMinNoticeHours).date,
          lastDate: addDays(today, Math.max(1, est.bookingMaxDaysAhead)),
          vacationStart: est.vacationStart,
          vacationEnd: est.vacationEnd,
        }}
        locale={locale}
        contactHref={contactHref}
      />
    </BookingShell>
  );
}
