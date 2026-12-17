// What kinds of things a business can let people book, and how each behaves.
// A pro never sees "slot/stay/quota scope": they pick "Table", "Chambre",
// "Hammam"... and the template decides which fields exist, whether a price
// makes sense (never for a table), its unit, and sensible defaults. Pure data,
// safe to import from client components.

export const TEMPLATE_KEYS = [
  "table",
  "private_event",
  "special_menu",
  "room",
  "treatment",
  "package",
  "session",
  "excursion",
  "gear_rental",
  "vehicle_rental",
  "visit",
  "appointment",
  "workshop",
  "other",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

// none = no price field and never shown to customers.
export type PriceUnit = "none" | "fixed" | "per_person" | "per_night" | "per_day";
// What the quota counts: people, units (rooms, cars, boards) or bookings
// (one visit / appointment at a time, whatever the party size).
export type CapacityUnit = "people" | "units" | "bookings";

export type BookingTemplate = {
  key: TemplateKey;
  kind: "slot" | "stay";
  price: PriceUnit;
  capacityUnit: CapacityUnit;
  // Ask for (and show) a duration — massages, lessons, excursions...
  hasDuration: boolean;
  // Stays: "pick-up / return" + "days" instead of "arrival / departure" + "nights".
  rental: boolean;
  defaults: {
    maxGuests: number;
    slotInterval: number;
    capacity: number | null;
    capacityScope: "slot" | "service" | "day";
    durationMinutes: number | null;
  };
};

const t = (
  key: TemplateKey,
  kind: "slot" | "stay",
  price: PriceUnit,
  capacityUnit: CapacityUnit,
  defaults: Partial<BookingTemplate["defaults"]>,
  extra: { hasDuration?: boolean; rental?: boolean } = {}
): BookingTemplate => ({
  key,
  kind,
  price,
  capacityUnit,
  hasDuration: extra.hasDuration ?? false,
  rental: extra.rental ?? false,
  defaults: {
    maxGuests: 10,
    slotInterval: 30,
    capacity: null,
    capacityScope: "slot",
    durationMinutes: null,
    ...defaults,
  },
});

export const BOOKING_TEMPLATES: Record<TemplateKey, BookingTemplate> = {
  table: t("table", "slot", "none", "people", { maxGuests: 12, capacityScope: "service" }),
  private_event: t("private_event", "slot", "none", "bookings", { maxGuests: 200, slotInterval: 60, capacity: 1, capacityScope: "day" }),
  special_menu: t("special_menu", "slot", "per_person", "people", { maxGuests: 12, capacityScope: "service" }),
  room: t("room", "stay", "per_night", "units", { maxGuests: 4 }),
  treatment: t("treatment", "slot", "fixed", "people", { maxGuests: 4, slotInterval: 60, durationMinutes: 60 }, { hasDuration: true }),
  package: t("package", "slot", "fixed", "people", { maxGuests: 4, slotInterval: 60, durationMinutes: 120 }, { hasDuration: true }),
  session: t("session", "slot", "per_person", "people", { maxGuests: 10, slotInterval: 60, durationMinutes: 90 }, { hasDuration: true }),
  excursion: t("excursion", "slot", "per_person", "people", { maxGuests: 20, slotInterval: 60, durationMinutes: 240 }, { hasDuration: true }),
  gear_rental: t("gear_rental", "stay", "per_day", "units", { maxGuests: 6 }, { rental: true }),
  vehicle_rental: t("vehicle_rental", "stay", "per_day", "units", { maxGuests: 9 }, { rental: true }),
  visit: t("visit", "slot", "none", "bookings", { maxGuests: 4, slotInterval: 60, capacity: 1, durationMinutes: 60 }, { hasDuration: true }),
  appointment: t("appointment", "slot", "none", "bookings", { maxGuests: 4, slotInterval: 30, capacity: 1, durationMinutes: 30 }, { hasDuration: true }),
  workshop: t("workshop", "slot", "per_person", "people", { maxGuests: 10, slotInterval: 60, durationMinutes: 120 }, { hasDuration: true }),
  other: t("other", "slot", "fixed", "people", {}),
};

export function getTemplate(key: string | null | undefined): BookingTemplate {
  return BOOKING_TEMPLATES[(key ?? "other") as TemplateKey] ?? BOOKING_TEMPLATES.other;
}

// ---- What each activity is offered at activation ----
// A preset = a template + its default (renamable) name. `nameKey` is the
// translation key in the "booking" namespace; the French text of that key is
// what gets stored as the offer's canonical name.

export type Preset = { id: string; template: TemplateKey; nameKey: string; checked?: boolean; detected?: boolean };

const CATEGORY_PRESETS: Record<string, Preset[]> = {
  restaurant: [
    { id: "table", template: "table", nameKey: "presetTable", checked: true },
    { id: "private_event", template: "private_event", nameKey: "presetPrivateEvent" },
    { id: "special_menu", template: "special_menu", nameKey: "presetSpecialMenu" },
  ],
  hebergement: [
    { id: "room", template: "room", nameKey: "presetRoom", checked: true },
    { id: "restaurant", template: "table", nameKey: "presetRestaurantTable" },
    { id: "spa", template: "treatment", nameKey: "presetHammamSpa" },
    { id: "massage", template: "treatment", nameKey: "presetMassage" },
    { id: "excursion", template: "excursion", nameKey: "presetExcursion" },
  ],
  "bien-etre": [
    { id: "treatment", template: "treatment", nameKey: "presetTreatment", checked: true },
    { id: "hammam", template: "treatment", nameKey: "presetHammam" },
    { id: "package", template: "package", nameKey: "presetPackage" },
  ],
  activite: [
    { id: "session", template: "session", nameKey: "presetSession", checked: true },
    { id: "gear_rental", template: "gear_rental", nameKey: "presetGearRental" },
    { id: "excursion", template: "excursion", nameKey: "presetExcursion" },
  ],
  "location-vehicules": [{ id: "vehicle_rental", template: "vehicle_rental", nameKey: "presetVehicleRental", checked: true }],
  "agences-immobilieres": [{ id: "visit", template: "visit", nameKey: "presetVisit", checked: true }],
  shopping: [
    { id: "appointment", template: "appointment", nameKey: "presetAppointment", checked: true },
    { id: "workshop", template: "workshop", nameKey: "presetWorkshop" },
  ],
};

const FALLBACK_PRESETS: Preset[] = [{ id: "appointment", template: "appointment", nameKey: "presetAppointment", checked: true }];

// Every preset, deduplicated — for "add another offer" whatever the activity.
export const ALL_PRESETS: Preset[] = (() => {
  const seen = new Set<string>();
  const out: Preset[] = [];
  for (const list of [...Object.values(CATEGORY_PRESETS), FALLBACK_PRESETS]) {
    for (const p of list) {
      if (seen.has(p.nameKey)) continue;
      seen.add(p.nameKey);
      out.push({ ...p, checked: false });
    }
  }
  return out;
})();

// A hotel's extra activities already declared on its fiche (other-activity
// tags, QR menu sections) — matched by keyword so they come pre-checked.
const ACTIVITY_HINTS: { presetId: string; pattern: RegExp }[] = [
  { presetId: "restaurant", pattern: /restaurant|resto|cuisine|table|brunch|bar|rooftop/i },
  { presetId: "spa", pattern: /spa|hammam|bien[- ]?[êe]tre|wellness|piscine chauff/i },
  { presetId: "massage", pattern: /massage|soin|beaut/i },
  { presetId: "excursion", pattern: /excursion|activit|surf|quad|balade|randonn|tour|kite/i },
];

export function presetsForEstablishment(
  categoryType: string | null | undefined,
  fiche: { services?: Record<string, string[]> | null; subcategories?: string[] | null; menuSections?: { kind: string }[] | null }
): Preset[] {
  const presets = (categoryType && CATEGORY_PRESETS[categoryType]) || FALLBACK_PRESETS;
  const declared = [
    ...(fiche.services?.fr ?? []),
    ...(fiche.subcategories ?? []),
    ...(fiche.menuSections ?? []).map((s) => (s.kind === "activites" ? "activités" : s.kind)),
  ].join(" | ");
  return presets.map((p) => {
    const detected = !p.checked && ACTIVITY_HINTS.some((h) => h.presetId === p.id && h.pattern.test(declared));
    return { ...p, checked: p.checked || detected, detected };
  });
}

// Best guess for offers created before templates existed.
export function guessTemplate(categoryType: string | null | undefined, kind: string): TemplateKey {
  if (kind === "stay") return categoryType === "location-vehicules" ? "vehicle_rental" : categoryType === "activite" ? "gear_rental" : "room";
  switch (categoryType) {
    case "restaurant":
      return "table";
    case "hebergement":
      return "table";
    case "bien-etre":
      return "treatment";
    case "activite":
      return "session";
    case "agences-immobilieres":
      return "visit";
    case "shopping":
      return "appointment";
    default:
      return "other";
  }
}

// Translation key ("booking" namespace) naming an offer's type: "Table",
// "Chambre", "Autre"... Plain function: used by server pages and client forms.
export function templateNameKey(template: string) {
  return template === "other" ? "presetOther" : ALL_PRESETS.find((p) => p.template === template)?.nameKey ?? "presetOther";
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
