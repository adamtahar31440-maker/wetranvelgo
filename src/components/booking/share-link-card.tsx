"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { Check, Copy, Download, ExternalLink, Link2 } from "lucide-react";

const NETWORKS = [
  { src: "instagram", key: "sourceInstagram" },
  { src: "facebook", key: "sourceFacebook" },
  { src: "tiktok", key: "sourceTiktok" },
  { src: "whatsapp", key: "sourceWhatsapp" },
] as const;

function withSrc(url: string, src: string) {
  return `${url}${url.includes("?") ? "&" : "?"}src=${src}`;
}

// The pro's booking link: copy it (plain or tagged per network so the stats
// show where bookings come from), open it, or download it as a QR code.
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
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      window.prompt("", value);
    }
    setCopied(key);
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
  }

  async function downloadQr() {
    const dataUrl = await QRCode.toDataURL(withSrc(url, "qr"), { margin: 2, width: 800, errorCorrectionLevel: "M" });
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
          onClick={() => copy(url, "main")}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ocean-dark px-3 py-2 text-sm font-semibold text-white hover:bg-ocean"
        >
          {copied === "main" ? <Check size={15} /> : <Copy size={15} />}
          {copied === "main" ? t("copied") : t("copy")}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {NETWORKS.map((n) => (
          <button
            key={n.src}
            type="button"
            onClick={() => copy(withSrc(url, n.src), n.src)}
            className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-foreground/70 hover:bg-sand/50"
          >
            {copied === n.src ? <Check size={13} /> : <Copy size={13} />}
            {copied === n.src ? t("copied") : t("copyFor", { network: t(n.key) })}
          </button>
        ))}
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
