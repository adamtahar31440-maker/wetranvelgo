import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { bookingMessages, RTL_LOCALES } from "@/lib/booking-i18n";
import { BookingLangSelect } from "@/components/booking/booking-lang-select";

// Page chrome shared by the public booking pages: business header, language
// picker, and the next-intl provider for the client parts.
export function BookingShell({
  locale,
  title,
  subtitle,
  photo,
  profileUrl,
  labels,
  children,
}: {
  locale: string;
  title: string;
  subtitle?: string | null;
  photo?: string | null;
  profileUrl?: string | null;
  labels: { viewProfile: string; poweredBy: string };
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={bookingMessages(locale)} timeZone="Africa/Casablanca">
      <div lang={locale} dir={RTL_LOCALES.includes(locale) ? "rtl" : "ltr"} className="mx-auto w-full max-w-lg px-4 pb-12">
        <header className="flex items-center gap-3 py-5">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold text-ocean-dark">{title}</h1>
            {subtitle && <p className="truncate text-sm text-foreground/60">{subtitle}</p>}
          </div>
          <BookingLangSelect locale={locale} />
        </header>
        {children}
        <footer className="mt-10 space-y-1 text-center text-xs text-foreground/50">
          {profileUrl && (
            <a href={profileUrl} className="block font-medium text-azur hover:underline">
              {labels.viewProfile}
            </a>
          )}
          <a href="https://wetravelgo.com" className="block hover:underline">
            {labels.poweredBy}
          </a>
        </footer>
      </div>
    </NextIntlClientProvider>
  );
}
