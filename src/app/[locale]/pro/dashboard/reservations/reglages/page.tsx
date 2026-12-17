import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, Plus } from "lucide-react";
import { safeCurrentUser } from "@/lib/auth";
import { getProfessionalByClerkId, getEstablishmentsByProfessionalId, getAllCategories } from "@/lib/admin-data";
import { getOffers } from "@/lib/bookings";
import { activateBooking, deleteOffer, saveBookingRules, setBookingEnabled } from "@/lib/booking-actions";
import { establishmentBookingUrl } from "@/lib/booking-utils";
import { ALL_PRESETS, presetsForEstablishment } from "@/lib/booking-templates";
import { ShareLinkCard } from "@/components/booking/share-link-card";
import { OfferForm, templateNameKey } from "@/components/booking/offer-form";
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
  searchParams: Promise<{ establishment?: string; saved?: string; error?: string }>;
}) {
  const { locale } = await params;
  const { establishment: establishmentParam, saved, error } = await searchParams;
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
  // This activity's presets (with what the fiche already declares pre-checked),
  // then every other type for "add another offer".
  const activityPresets = presetsForEstablishment(categoryType, est);
  const addPresets = [...activityPresets, ...ALL_PRESETS.filter((p) => !activityPresets.some((a) => a.nameKey === p.nameKey))];
  const activeOffers = offers.filter((o) => o.active).length;
  const tabs =
    myEstablishments.length > 1 ? (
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
    ) : null;
  const back = (
    <div className="flex flex-wrap gap-4">
      <Link href={`/${locale}/pro/dashboard?establishment=${est.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-azur hover:underline">
        <ArrowLeft size={16} className="rtl:rotate-180" /> {t("back")}
      </Link>
      {offers.length > 0 && (
        <Link href={`/${locale}/pro/dashboard/reservations`} className="text-sm font-medium text-azur hover:underline">
          {t("backToBookings")}
        </Link>
      )}
    </div>
  );

  // ---- First time: "what can your customers book?" ----
  if (offers.length === 0) {
    return (
      <div className="space-y-6">
        {back}
        <h1 className="text-2xl font-semibold text-ocean-dark">{t("settingsTitle", { name: est.name.fr })}</h1>
        {tabs}
        <section className="space-y-4 rounded-2xl border border-black/5 bg-white p-6">
          <div>
            <h2 className="text-lg font-semibold text-ocean-dark">{t("setupTitle")}</h2>
            <p className="mt-1 text-sm text-foreground/60">{t("setupIntro")}</p>
          </div>
          {error === "nothing" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t("setupNothing")}</p>}
          <form action={activateBooking} className="space-y-3">
            <input type="hidden" name="establishmentId" value={est.id} />
            <input type="hidden" name="locale" value={locale} />
            {activityPresets.map((p) => (
              <label key={p.id} className="flex items-center gap-3 rounded-xl border border-black/10 px-4 py-3 text-sm font-medium text-ocean-dark has-[:checked]:border-ocean-dark has-[:checked]:bg-ocean-dark/[0.04]">
                <input type="checkbox" name="presets" value={p.id} defaultChecked={p.checked} className="h-4 w-4" />
                <span className="flex-1">{t(p.nameKey as "presetTable")}</span>
                {p.detected && <span className="text-xs font-normal text-foreground/50">{t("setupDetected")}</span>}
              </label>
            ))}
            <input name="otherName" maxLength={120} placeholder={t("setupOtherPlaceholder")} className={inputClass} />
            <p className="text-xs text-foreground/50">{t("cardPitchBody")}</p>
            <SubmitButton label={t("activate")} pendingLabel={t("saving")} />
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {saved === "1" && <UpdateSuccessBanner message={t("saved")} />}
      {back}
      <h1 className="text-2xl font-semibold text-ocean-dark">{t("settingsTitle", { name: est.name.fr })}</h1>
      {tabs}

      {/* On / off + the link */}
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
          ) : (
            activeOffers > 0 && (
              <form action={setBookingEnabled.bind(null, est.id, true)}>
                <button type="submit" className="rounded-full bg-terracotta px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                  {t("enable")}
                </button>
              </form>
            )
          )}
        </div>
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
          <details key={o.id} className="rounded-xl border border-black/10" open={offers.length === 1}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
              <span className="font-semibold text-ocean-dark">
                {o.name.fr}
                {!o.active && <span className="ms-2 text-xs font-normal text-foreground/40">(off)</span>}
              </span>
              <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs text-foreground/60">{t(templateNameKey(o.template) as "presetTable")}</span>
            </summary>
            <div className="space-y-4 border-t border-black/5 px-4 py-4">
              <OfferForm
                establishmentId={est.id}
                locale={locale}
                establishmentHours={est.hours?.fr ?? ""}
                offer={{
                  id: o.id,
                  template: o.template,
                  kind: o.kind,
                  name: o.name.fr,
                  description: o.description?.fr ?? "",
                  priceMad: o.priceMad,
                  maxGuests: o.maxGuests,
                  slotInterval: o.slotInterval,
                  capacity: o.capacity,
                  capacityScope: o.capacityScope,
                  durationMinutes: o.durationMinutes,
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

        <details className="rounded-xl border border-dashed border-ocean-dark/30">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-ocean-dark">
            <Plus size={16} /> {t("addOffer")}
          </summary>
          <div className="border-t border-black/5 px-4 py-4">
            <OfferForm establishmentId={est.id} locale={locale} establishmentHours={est.hours?.fr ?? ""} presets={addPresets} />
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
