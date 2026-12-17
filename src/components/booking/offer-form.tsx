"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { saveOffer } from "@/lib/booking-actions";
import { HoursEditor } from "@/components/hours-editor";
import { SubmitButton } from "@/components/submit-button";

const inputClass = "w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-ocean-dark";
const labelClass = "mb-1 block text-xs font-semibold text-foreground/60";
const INTERVALS = [15, 20, 30, 45, 60, 90, 120];

export type OfferFormValue = {
  id: number;
  kind: string;
  name: string;
  description: string;
  priceMad: number | null;
  maxGuests: number;
  slotInterval: number;
  capacity: number | null;
  capacityScope: string;
  hours: string | null;
  active: boolean;
};

// Create/edit one bookable offer: what it is, how it's booked (time slot or
// stay), its own schedule and its optional quota — all set by the pro.
export function OfferForm({
  establishmentId,
  locale,
  establishmentHours,
  offer,
  defaultKind,
}: {
  establishmentId: number;
  locale: string;
  establishmentHours: string;
  offer?: OfferFormValue;
  defaultKind: "slot" | "stay";
}) {
  const t = useTranslations("booking");
  const tDash = useTranslations("dashboard");
  const [kind, setKind] = useState(offer?.kind ?? defaultKind);
  const [hoursMode, setHoursMode] = useState(offer?.hours ? "custom" : "establishment");
  const id = offer?.id ?? "new";

  return (
    <form action={saveOffer} className="space-y-4">
      <input type="hidden" name="establishmentId" value={establishmentId} />
      <input type="hidden" name="locale" value={locale} />
      {offer && <input type="hidden" name="id" value={offer.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor={`of-name-${id}`}>{t("offerName")}</label>
          <input id={`of-name-${id}`} name="name" required maxLength={120} defaultValue={offer?.name ?? ""} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor={`of-price-${id}`}>{t("offerPrice")}</label>
          <input
            id={`of-price-${id}`}
            name="priceMad"
            type="number"
            min={0}
            step={1}
            defaultValue={offer?.priceMad ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <div>
        <label className={labelClass} htmlFor={`of-desc-${id}`}>{t("offerDescription")}</label>
        <textarea
          id={`of-desc-${id}`}
          name="description"
          rows={2}
          maxLength={500}
          defaultValue={offer?.description ?? ""}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-foreground/50">{t("writeInFrench")}</p>
      </div>

      <fieldset>
        <legend className={labelClass}>{t("offerKind")}</legend>
        <div className="space-y-1.5 text-sm">
          {(["slot", "stay"] as const).map((k) => (
            <label key={k} className="flex items-start gap-2">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-1" />
              {k === "slot" ? t("kindSlot") : t("kindStay")}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor={`of-max-${id}`}>{t("offerMaxGuests")}</label>
          <input
            id={`of-max-${id}`}
            name="maxGuests"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={offer?.maxGuests ?? (kind === "stay" ? 6 : 10)}
            className={inputClass}
          />
        </div>
        {kind === "slot" && (
          <div>
            <label className={labelClass} htmlFor={`of-int-${id}`}>{t("offerInterval")}</label>
            <select id={`of-int-${id}`} name="slotInterval" defaultValue={offer?.slotInterval ?? 30} className={inputClass}>
              {INTERVALS.map((m) => (
                <option key={m} value={m}>
                  {t("minutes", { count: m })}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-sand/30 p-3">
        <label className={labelClass} htmlFor={`of-cap-${id}`}>{t("offerCapacity")}</label>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id={`of-cap-${id}`}
            name="capacity"
            type="number"
            min={1}
            defaultValue={offer?.capacity ?? ""}
            className="w-28 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-ocean-dark"
          />
          {kind === "slot" && (
            <label className="flex items-center gap-2 text-sm text-foreground/70">
              {t("capacityScope")}
              <select
                name="capacityScope"
                defaultValue={offer?.capacityScope ?? "service"}
                className="rounded-lg border border-black/10 bg-white px-2 py-1.5 text-sm"
              >
                <option value="slot">{t("scopeSlot")}</option>
                <option value="service">{t("scopeService")}</option>
                <option value="day">{t("scopeDay")}</option>
              </select>
            </label>
          )}
        </div>
        <p className="mt-1.5 text-xs text-foreground/50">{kind === "slot" ? t("capacityHintSlot") : t("capacityHintStay")}</p>
      </div>

      {kind === "slot" && (
        <fieldset>
          <legend className={labelClass}>{t("offerHours")}</legend>
          <div className="space-y-1.5 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="hoursMode"
                value="establishment"
                checked={hoursMode === "establishment"}
                onChange={() => setHoursMode("establishment")}
              />
              {t("useEstablishmentHours")}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="hoursMode" value="custom" checked={hoursMode === "custom"} onChange={() => setHoursMode("custom")} />
              {t("customHours")}
            </label>
          </div>
          {hoursMode === "establishment" && establishmentHours && (
            <p className="mt-2 whitespace-pre-line rounded-lg bg-black/[0.03] px-3 py-2 text-xs text-foreground/60">{establishmentHours}</p>
          )}
          {hoursMode === "custom" && (
            <div className="mt-2">
              <HoursEditor
                name="hours"
                defaultValue={offer?.hours ?? establishmentHours}
                dayLabels={[
                  tDash("dayMon"),
                  tDash("dayTue"),
                  tDash("dayWed"),
                  tDash("dayThu"),
                  tDash("dayFri"),
                  tDash("daySat"),
                  tDash("daySun"),
                ]}
                copyLabel={tDash("hoursCopyPrevious")}
                closedLabel={tDash("hoursClosed")}
                openLabel={tDash("hoursOpenDay")}
                addRangeLabel={tDash("hoursAddRange")}
              />
            </div>
          )}
        </fieldset>
      )}

      <label className="flex items-center gap-2 text-sm font-medium text-foreground/80">
        <input type="checkbox" name="active" defaultChecked={offer?.active ?? true} />
        {t("offerActive")}
      </label>

      <SubmitButton label={t("save")} pendingLabel={t("saving")} />
    </form>
  );
}
