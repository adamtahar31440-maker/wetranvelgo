import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Section } from "@/components/section";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "proLanding" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { canonical: `https://wetravelgo.com/${locale}/pro` },
  };
}

export default async function ProLandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("proLanding");
  const tNav = await getTranslations("nav");

  const dashboardPath = `/${locale}/pro/dashboard`;
  const signInHref = `/${locale}/sign-in?redirect_url=${encodeURIComponent(dashboardPath)}`;
  const signUpHref = `/${locale}/sign-up?redirect_url=${encodeURIComponent(dashboardPath)}`;

  return (
    <div>
      <div className="bg-ocean-dark py-16 text-white">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h1 className="text-3xl font-semibold sm:text-4xl">{t("title")}</h1>
          <p className="mt-4 text-white/80">{t("intro")}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={signUpHref}
              className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-ocean-dark hover:bg-white/90"
            >
              {t("createAccount")}
            </Link>
            <Link
              href={signInHref}
              className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              {tNav("signIn")}
            </Link>
          </div>
        </div>
      </div>

      <Section>
        <div className="mx-auto max-w-xl rounded-2xl border border-black/5 bg-white p-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-azur">{t("launchOffer")}</p>
          <p className="mt-2 text-3xl font-semibold text-ocean-dark">{t("free")}</p>
          <p className="mt-3 text-sm text-foreground/70">{t("freeBody")}</p>
          <Link
            href={signUpHref}
            className="mt-6 inline-block rounded-full bg-ocean-dark px-6 py-2.5 text-sm font-semibold text-white hover:bg-ocean"
          >
            {t("createListing")}
          </Link>
        </div>

        <p className="mt-10 text-center text-sm text-foreground/60">{t("validationNote")}</p>
      </Section>
    </div>
  );
}
