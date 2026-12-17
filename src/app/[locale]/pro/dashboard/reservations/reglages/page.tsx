import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, BedDouble, Clock, Plus } from "lucide-react";
import { safeCurrentUser } from "@/lib/auth";
import { getProfessionalByClerkId, getEstablishmentsByProfessionalId, getAllCategories } from "@/lib/admin-data";
import { getOffers } from "@/lib/bookings";
import { activateBooking, deleteOffer, saveBookingRules, setBookingEnabled } from "@/lib/booking-actions";
import { defaultKindForCategory, establishmentBookingUrl } from "@/lib/booking-utils";
import { ShareLinkCard } from "@/components/booking/share-link-card";
import { OfferForm } from "@/components/booking/offer-form";
import { SubmitButton } from "@/components/submit-button";
import { ConfirmSubmitButton } from "@/components/admin/confirm-button";
import { UpdateSuccessBanner } from "@/components/update-success-banner";
import { cn } from "@/lib/utils";

const inputClass = "w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-ocean-dark";
const labelClass = "mb-1 block text-xs font-semibold text-foreground/60";

export default async function BookingSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ establishment?: string; saved?: string }>;
}) {
  const { locale } = await params;
  const { establishment: establishmentParam, saved } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("booking");

  const user = await safeCurrentUser();
  const professional = user ? await getProfessionalByClerkId(user.id) : null;
  if (!professional) redirect(`/${locale}/pro/dashboard`);

  const [myEstablishments, allCategories] = await Promise.all([
    getEstablishmentsByProfessionalId(professional.id),
    getAllCategories(),
  ]);
  const est = myEstablishments.find((e) => e.id === Number(establishmentParam)) ?? myEstablishments[0];
  if (!est) redirect(`/${locale}/pro/dashboard`);

  const offers = await getOffers(est.id);
  const categoryType = allCategories.find((c) => c.id === est.categoryId)?.type;
  const defaultKind = defaultKindForCategory(categoryType);
  const activeOffers = offers.filter((o) => o.active).length;

  return (
    <div className="space-y-6">
      {saved === "1" && <UpdateSuccessBanner message={t("saved")} />}
      <div className="flex flex-wrap gap-4">
        <Link href={`/${locale}/pro/dashboard?establishment=${est.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-azur hover:underline">
          <ArrowLeft size={16} className="rtl:rotate-180" /> {t("back")}
        </Link>
        <Link href={`/${locale}/pro/dashboard/reservations`} className="text-sm font-medium text-azur hover:underline">
          {t("backToBookings")}
        </Link>
      </div>

      <h1 className="text-2xl font-semibold text-ocean-dark">{t("settingsTitle", { name: est.name.fr })}</h1>

      {myEstablishments.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {myEstablishments.map((e) => (
            <Link
              key={e.id}
              href={`/${locale}/pro/dashboard/reservations/reglages?establishment=${e.id}`}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold",
                e.id === est.id ? "bg-ocean-dark text-white" : "border border-black/10 text-foreground/70 hover:bg-black/5"
              )}
            >
              {e.name.fr}
            </Link>
          ))}
        </div>
      )}

      {/* On / off */}
      <section className="space-y-3 rounded-2xl border border-black/5 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ocean-dark">{t("enabledTitle")}</h2>
            <p className="mt-1 text-sm text-foreground/60">{est.bookingEnabled ? t("enabledOn") : t("enabledOff")}</p>
          </div>
          {est.bookingEnabled ? (
            <form action={setBookingEnabled.bind(null, est.id, false)}>
              <button type="submit" className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold text-foreground/70 hover:bg-black/5">
                {t("disable")}
              </button>
            </form>
          ) : activeOffers > 0 ? (
            <form action={setBookingEnabled.bind(null, est.id, true)}>
              <button type="submit" className="rounded-full bg-terracotta px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                {t("enable")}
              </button>
            </form>
          ) : (
            <form action={activateBooking}>
              <input type="hidden" name="establishmentId" value={est.id} />
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="rounded-full bg-terracotta px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                {t("activate")}
              </button>
            </form>
          )}
        </div>
        {!est.bookingEnabled && <p className="text-xs text-foreground/50">{t("cardPitchBody")}</p>}
        {est.bookingEnabled && (
          <ShareLinkCard
            url={establishmentBookingUrl(est.slug)}
            title={t("linkTitle")}
            hint={t("linkHint")}
            inactiveNote={est.status !== "active" ? t("linkInactive") : null}
            qrFileName={`reservation-${est.slug}`}
          />
        )}
      </section>

      {/* Offers */}
      <section className="space-y-4 rounded-2xl border border-black/5 bg-white p-5">
        <div>
          <h2 className="text-sm font-semibold text-ocean-dark">{t("offersTitle")}</h2>
          <p className="mt-1 text-sm text-foreground/60">{t("offersIntro")}</p>
          {est.bookingEnabled && activeOffers === 1 && <p className="mt-1 text-xs text-foreground/50">{t("lastOfferWarning")}</p>}
        </div>

        {offers.map((o) => (
          <details key={o.id} className="group rounded-xl border border-black/10" open={offers.length === 1}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
              <span className="font-semibold text-ocean-dark">
                {o.name.fr}
                {!o.active && <span className="ms-2 text-xs font-normal text-foreground/40">(off)</span>}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-foreground/50">
                {o.kind === "stay" ? <BedDouble size={14} aria-hidden /> : <Clock size={14} aria-hidden />}
                {o.capacity != null && <span>{o.capacity}</span>}
              </span>
            </summary>
            <div className="space-y-4 border-t border-black/5 px-4 py-4">
              <OfferForm
                establishmentId={est.id}
                locale={locale}
                establishmentHours={est.hours?.fr ?? ""}
                defaultKind={defaultKind}
                offer={{
                  id: o.id,
                  kind: o.kind,
                  name: o.name.fr,
                  description: o.description?.fr ?? "",
                  priceMad: o.priceMad,
                  maxGuests: o.maxGuests,
                  slotInterval: o.slotInterval,
                  capacity: o.capacity,
                  capacityScope: o.capacityScope,
                  hours: o.hours,
                  active: o.active,
                }}
              />
              <form action={deleteOffer.bind(null, o.id, locale)}>
                <ConfirmSubmitButton confirmText={t("deleteOfferConfirm")} className="text-sm text-red-600 hover:underline">
                  {t("deleteOffer")}
                </ConfirmSubmitButton>
              </form>
            </div>
          </details>
        ))}

        <details className="rounded-xl border border-dashed border-ocean-dark/30" open={offers.length === 0}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-ocean-dark">
            <Plus size={16} /> {t("addOffer")}
          </summary>
          <div className="border-t border-black/5 px-4 py-4">
            <OfferForm establishmentId={est.id} locale={locale} establishmentHours={est.hours?.fr ?? ""} defaultKind={defaultKind} />
          </div>
        </details>
      </section>

      {/* General rules */}
      <section className="rounded-2xl border border-black/5 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-ocean-dark">{t("generalTitle")}</h2>
        <form action={saveBookingRules} className="space-y-4">
          <input type="hidden" name="establishmentId" value={est.id} />
          <input type="hidden" name="locale" value={locale} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="minNoticeHours">{t("minNotice")}</label>
              <input id="minNoticeHours" name="minNoticeHours" type="number" min={0} max={720} defaultValue={est.bookingMinNoticeHours} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="maxDaysAhead">{t("maxDaysAhead")}</label>
              <input id="maxDaysAhead" name="maxDaysAhead" type="number" min={1} max={365} defaultValue={est.bookingMaxDaysAhead} className={inputClass} />
            </div>
          </div>
          <p className="text-xs text-foreground/50">{t("vacationNote")}</p>
          <SubmitButton label={t("save")} pendingLabel={t("saving")} />
        </form>
      </section>
    </div>
  );
}
