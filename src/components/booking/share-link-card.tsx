"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { Check, Copy, Download, ExternalLink, Link2 } from "lucide-react";

// The pro's one booking link — the same everywhere (Instagram bio, Facebook,
// WhatsApp, website...): copy it, open it, or download it as a QR code.
export function ShareLinkCard({
  url,
  title,
  hint,
  inactiveNote,
  qrFileName,
}: {
  url: string;
  title: string;
  hint?: string;
  inactiveNote?: string | null;
  qrFileName: string;
}) {
  const t = useTranslations("booking");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("", url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function downloadQr() {
    const dataUrl = await QRCode.toDataURL(url, { margin: 2, width: 800, errorCorrectionLevel: "M" });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${qrFileName}.png`;
    a.click();
  }

  return (
    <div className="rounded-2xl border border-ocean-dark/15 bg-ocean-dark/[0.03] p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-ocean-dark">
        <Link2 size={16} aria-hidden /> {title}
      </p>
      {hint && <p className="mt-1 text-xs text-foreground/60">{hint}</p>}
      {inactiveNote && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{inactiveNote}</p>}
      <div className="mt-3 flex items-center gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          dir="ltr"
          className="min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-foreground/80"
        />
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ocean-dark px-3 py-2 text-sm font-semibold text-white hover:bg-ocean"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? t("copied") : t("copy")}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadQr}
          className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-foreground/70 hover:bg-sand/50"
        >
          <Download size={13} /> {t("downloadQr")}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-azur hover:bg-sand/50"
        >
          <ExternalLink size={13} /> {t("openPage")}
        </a>
      </div>
    </div>
  );
}
