"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { saveOffer } from "@/lib/booking-actions";
import { ALL_PRESETS, formatDuration, getTemplate, type Preset, type TemplateKey } from "@/lib/booking-templates";
import { HoursEditor } from "@/components/hours-editor";
import { SubmitButton } from "@/components/submit-button";

const inputClass = "w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-ocean-dark";
const labelClass = "mb-1 block text-xs font-semibold text-foreground/60";
const INTERVALS = [15, 20, 30, 45, 60, 90, 120];
const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480, 600];

export type OfferFormValue = {
  id: number;
  template: string;
  kind: string;
  name: string;
  description: string;
  priceMad: number | null;
  maxGuests: number;
  slotInterval: number;
  capacity: number | null;
  capacityScope: string;
  durationMinutes: number | null;
  hours: string | null;
  active: boolean;
};

// Label of an offer's type, e.g. "Table", "Chambre", "Autre".
export function templateNameKey(template: string) {
  return template === "other" ? "presetOther" : ALL_PRESETS.find((p) => p.template === template)?.nameKey ?? "presetOther";
}

// One bookable offer. The template (Table, Chambre, Hammam...) decides which
// fields exist: a table never has a price, a room counts rooms per night, a
// massage has a duration... Technical settings sit under "Réglages avancés".
export function OfferForm({
  establishmentId,
  locale,
  establishmentHours,
  offer,
  presets,
}: {
  establishmentId: number;
  locale: string;
  establishmentHours: string;
  offer?: OfferFormValue;
  // New offer only: the types to choose from, this activity's first.
  presets?: Preset[];
}) {
  const t = useTranslations("booking");
  const tDash = useTranslations("dashboard");
  const firstPreset = presets?.[0];
  const [templateKey, setTemplateKey] = useState<TemplateKey>(
    (offer?.template as TemplateKey) ?? firstPreset?.template ?? "other"
  );
  const [name, setName] = useState(offer?.name ?? (firstPreset ? t(firstPreset.nameKey as "presetTable") : ""));
  const [nameTouched, setNameTouched] = useState(!!offer);
  const template = getTemplate(templateKey);
  const [otherKind, setOtherKind] = useState(offer?.kind ?? "slot");
  const kind = template.key === "other" ? otherKind : template.kind;
  const [hoursMode, setHoursMode] = useState(offer?.hours ? "custom" : "establishment");
  const id = offer?.id ?? "new";
  const d = offer && offer.template === templateKey ? offer : null;

  const priceLabel = {
    none: "",
    fixed: t("priceFixed"),
    per_person: t("pricePerPerson"),
    per_night: t("pricePerNight"),
    per_day: t("pricePerDay"),
  }[template.price];
  const capacityLabel =
    template.capacityUnit === "bookings"
      ? t("capacityBookings")
      : template.key === "table" || template.key === "special_menu"
        ? t("capacityCovers")
        : template.key === "room"
          ? t("capacityRooms")
          : template.capacityUnit === "units"
            ? t("capacityUnits")
            : t("capacityPeople");

  return (
    <form action={saveOffer} className="space-y-4">
      <input type="hidden" name="establishmentId" value={establishmentId} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="template" value={templateKey} />
      {offer && <input type="hidden" name="id" value={offer.id} />}

      {presets && (
        <div>
          <label className={labelClass} htmlFor={`of-type-${id}`}>{t("offerType")}</label>
          <select
            id={`of-type-${id}`}
            value={`${templateKey}|${presets.find((p) => p.template === templateKey)?.id ?? ""}`}
            onChange={(e) => {
              const [tpl, presetId] = e.target.value.split("|");
              setTemplateKey(tpl as TemplateKey);
              const preset = presets.find((p) => p.id === presetId);
              if (!nameTouched) setName(preset ? t(preset.nameKey as "presetTable") : "");
            }}
            className={inputClass}
          >
            {presets.map((p) => (
              <option key={p.id} value={`${p.template}|${p.id}`}>
                {t(p.nameKey as "presetTable")}
              </option>
            ))}
            <option value="other|">{t("presetOther")}</option>
          </select>
        </div>
      )}

      <div>
        <label className={labelClass} htmlFor={`of-name-${id}`}>{t("offerName")}</label>
        <input
          id={`of-name-${id}`}
          name="name"
          required
          maxLength={120}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameTouched(true);
          }}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-foreground/50">
          {offer && <>{t(templateNameKey(offer.template) as "presetTable")} · </>}
          {t("renameHint")}
        </p>
      </div>

      <div>
        <label className={labelClass} htmlFor={`of-desc-${id}`}>{t("offerDescription")}</label>
        <textarea id={`of-desc-${id}`} name="description" rows={2} maxLength={500} defaultValue={offer?.description ?? ""} className={inputClass} />
        <p className="mt-1 text-xs text-foreground/50">{t("writeInFrench")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {template.price !== "none" && (
          <div>
            <label className={labelClass} htmlFor={`of-price-${id}`}>{priceLabel}</label>
            <input id={`of-price-${id}`} name="priceMad" type="number" min={0} step={1} defaultValue={offer?.priceMad ?? ""} className={inputClass} />
          </div>
        )}
        {template.hasDuration && (
          <div>
            <label className={labelClass} htmlFor={`of-dur-${id}`}>{t("duration")}</label>
            <select
              key={`dur-${templateKey}`}
              id={`of-dur-${id}`}
              name="durationMinutes"
              defaultValue={d?.durationMinutes ?? template.defaults.durationMinutes ?? 60}
              className={inputClass}
            >
              {DURATIONS.map((m) => (
                <option key={m} value={m}>
                  {formatDuration(m)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className={labelClass} htmlFor={`of-max-${id}`}>{t("offerMaxGuests")}</label>
          <input
            key={`max-${templateKey}`}
            id={`of-max-${id}`}
            name="maxGuests"
            type="number"
            min={1}
            max={500}
            required
            defaultValue={d?.maxGuests ?? template.defaults.maxGuests}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass} htmlFor={`of-cap-${id}`}>{capacityLabel}</label>
          <input
            key={`cap-${templateKey}`}
            id={`of-cap-${id}`}
            name="capacity"
            type="number"
            min={1}
            defaultValue={d ? d.capacity ?? "" : template.defaults.capacity ?? ""}
            className={inputClass}
          />
        </div>
      </div>
      <p className="-mt-2 text-xs text-foreground/50">{t("capacityHint")}</p>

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

      {(template.key === "other" || kind === "slot") && (
        <details className="rounded-xl bg-black/[0.02] px-3 py-2" open={template.key === "other"}>
          <summary className="cursor-pointer text-xs font-semibold text-foreground/60">{t("advanced")}</summary>
          <div className="mt-3 space-y-4">
            {template.key === "other" && (
              <fieldset>
                <legend className={labelClass}>{t("offerKind")}</legend>
                <div className="space-y-1.5 text-sm">
                  {(["slot", "stay"] as const).map((k) => (
                    <label key={k} className="flex items-start gap-2">
                      <input type="radio" name="kind" value={k} checked={otherKind === k} onChange={() => setOtherKind(k)} className="mt-1" />
                      {k === "slot" ? t("kindSlot") : t("kindStay")}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {kind === "slot" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor={`of-int-${id}`}>{t("offerInterval")}</label>
                  <select
                    key={`int-${templateKey}`}
                    id={`of-int-${id}`}
                    name="slotInterval"
                    defaultValue={d?.slotInterval ?? template.defaults.slotInterval}
                    className={inputClass}
                  >
                    {INTERVALS.map((m) => (
                      <option key={m} value={m}>
                        {t("minutes", { count: m })}
                      </option>
                    ))}
                  </select>
                </div>
                {template.capacityUnit !== "bookings" && (
                  <div>
                    <label className={labelClass} htmlFor={`of-scope-${id}`}>{t("capacityScope")}</label>
                    <select
                      key={`scope-${templateKey}`}
                      id={`of-scope-${id}`}
                      name="capacityScope"
                      defaultValue={d?.capacityScope ?? template.defaults.capacityScope}
                      className={inputClass}
                    >
                      <option value="slot">{t("scopeSlot")}</option>
                      <option value="service">{t("scopeService")}</option>
                      <option value="day">{t("scopeDay")}</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        </details>
      )}

      <label className="flex items-center gap-2 text-sm font-medium text-foreground/80">
        <input type="checkbox" name="active" defaultChecked={offer?.active ?? true} />
        {t("offerActive")}
      </label>

      <SubmitButton label={t("save")} pendingLabel={t("saving")} />
    </form>
  );
}
