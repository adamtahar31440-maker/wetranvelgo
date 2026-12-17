import type { ReactNode } from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "../globals.css";

const inter = Inter({ variable: "--font-body", subsets: ["latin"] });

// Booking pages shared on social networks (/reserver/...) and the customer's
// status page (/reservation/...). Like the QR menu, they live outside the
// [locale] segment — a link in an Instagram bio can't carry the visitor's
// language — so each page detects/switches it itself. The root layout is a
// bare pass-through, hence <html>/<body> here.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function BookingLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-sand/30">{children}</body>
    </html>
  );
}
