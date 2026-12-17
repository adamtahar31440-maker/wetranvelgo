"use client";

import { Globe } from "lucide-react";
import { localeNames, routing } from "@/i18n/routing";

// Switches language by reloading with ?lang=xx (keeps ?src= & co).
export function BookingLangSelect({ locale }: { locale: string }) {
  return (
    <label className="relative flex shrink-0 items-center gap-1 rounded-full border border-black/10 bg-white px-2.5 py-1.5 text-xs text-foreground/70">
      <Globe size={14} aria-hidden />
      <select
        aria-label="Language"
        value={locale}
        onChange={(e) => {
          const url = new URL(window.location.href);
          url.searchParams.set("lang", e.target.value);
          window.location.assign(url.toString());
        }}
        className="appearance-none bg-transparent pe-1 outline-none"
      >
        {routing.locales.map((code) => (
          <option key={code} value={code}>
            {localeNames[code] ?? code}
          </option>
        ))}
      </select>
    </label>
  );
}
