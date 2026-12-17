import { createTranslator } from "next-intl";
import { routing } from "@/i18n/routing";
import fr from "../../messages/fr.json";
import en from "../../messages/en.json";
import ar from "../../messages/ar.json";
import es from "../../messages/es.json";
import de from "../../messages/de.json";
import it from "../../messages/it.json";
import pt from "../../messages/pt.json";
import ru from "../../messages/ru.json";
import zh from "../../messages/zh.json";
import ko from "../../messages/ko.json";
import tr from "../../messages/tr.json";
import he from "../../messages/he.json";

// The customer-facing booking pages (/reserver, /reservation) live outside
// next-intl's [locale] segment — like the QR menu, a link shared on Instagram
// can't carry the visitor's language — and booking e-mails are sent outside
// any request locale, so both read the same messages/*.json files directly.
const ALL = { fr, en, ar, es, de, it, pt, ru, zh, ko, tr, he } as const;

export type BookingLocale = keyof typeof ALL;

export function toBookingLocale(locale: string | null | undefined): BookingLocale {
  return locale && locale in ALL ? (locale as BookingLocale) : "fr";
}

export function bookingMessages(locale: string) {
  const m = ALL[toBookingLocale(locale)];
  return { bookingPage: m.bookingPage, bookingEmail: m.bookingEmail };
}

export function bookingPageT(locale: string) {
  const l = toBookingLocale(locale);
  return createTranslator({ locale: l, messages: ALL[l], namespace: "bookingPage" });
}

export function bookingEmailT(locale: string) {
  const l = toBookingLocale(locale);
  return createTranslator({ locale: l, messages: ALL[l], namespace: "bookingEmail" });
}

// Visitor's language: explicit ?lang= first, then the browser's preferences.
export function detectLocale(acceptLanguage: string | null, preferred: string | null | undefined): string {
  const locales = routing.locales as readonly string[];
  if (preferred && locales.includes(preferred)) return preferred;
  if (acceptLanguage) {
    const tags = acceptLanguage.split(",").map((t) => t.trim().split(";")[0].split("-")[0].toLowerCase());
    for (const tag of tags) if (locales.includes(tag)) return tag;
  }
  return routing.defaultLocale;
}

export const RTL_LOCALES = ["ar", "he"];
