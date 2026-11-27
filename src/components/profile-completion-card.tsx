import { CheckCircle2, Circle, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { isPubliclyListed, profileCompletion, profileCompletionStrings } from "@/lib/profile-completion";

// Dashboard gauge — same checklist as the reminder emails, so the pro sees
// exactly what's missing without waiting for (or opening) an email.
export function ProfileCompletionCard({
  establishment,
  categoryType,
  locale,
  admin = false,
}: {
  establishment: Parameters<typeof isPubliclyListed>[0];
  categoryType: string | null | undefined;
  locale: string;
  // Super-admin view: same checklist, worded for the team instead of the pro.
  admin?: boolean;
}) {
  const { items, percent } = profileCompletion(establishment, categoryType);
  const base = profileCompletionStrings(locale);
  const s = admin
    ? {
        ...base,
        title: "Complétion de la fiche",
        intro: "Ce qu'il manque encore au pro pour atteindre 100 % :",
        complete: "Fiche complète, rien à relancer.",
        hiddenTitle: "Fiche cachée sur le site public",
        hiddenBody:
          "Il manque des éléments indispensables (en rouge ci-dessous). Elle apparaîtra automatiquement dès qu'ils seront remplis. Le menu QR fonctionne quand même.",
      }
    : base;
  const bar = percent >= 80 ? "bg-green-600" : percent >= 50 ? "bg-terracotta" : "bg-red-600";

  const hidden = !isPubliclyListed(establishment);

  return (
    <section className={cn("rounded-2xl border bg-white p-6", hidden ? "border-red-200" : "border-black/5")}>
      {hidden && (
        <div className="mb-4 flex items-start gap-3 rounded-xl bg-red-50 p-4">
          <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-red-800">{s.hiddenTitle}</p>
            <p className="mt-1 text-sm text-red-700">{s.hiddenBody}</p>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ocean-dark">{s.title}</h2>
        <span className="text-sm font-bold text-ocean-dark">{percent} %</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/5">
        <div className={cn("h-full rounded-full transition-all", bar)} style={{ width: `${Math.max(percent, 3)}%` }} />
      </div>
      <p className="mt-3 text-sm text-foreground/60">{percent === 100 ? s.complete : s.intro}</p>
      {percent < 100 && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key} className="flex items-start gap-2 text-sm">
              {item.done ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden />
              ) : (
                <Circle className={cn("mt-0.5 h-4 w-4 shrink-0", item.level === "essential" ? "text-red-500" : "text-foreground/30")} aria-hidden />
              )}
              <span className={item.done ? "text-foreground/40 line-through" : "text-foreground/80"}>
                {s.items[item.key]}
                {!item.done && (
                  <span className={cn("ms-1 text-xs", item.level === "essential" ? "font-semibold text-red-600" : "text-foreground/40")}>
                    · {s.levels[item.level]}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
