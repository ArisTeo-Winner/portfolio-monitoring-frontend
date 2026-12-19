import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { ConfirmDeletionLinkForm } from "@/features/account-deletion/components/confirm-deletion-link-form";

type Params = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "settings.dangerZone.confirmLink" });
  return {
    title: t("title"),
    // The URL carries the single-use deletion token; never leak it via Referer.
    referrer: "no-referrer",
  };
}

export default async function ConfirmDeletionPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("settings.dangerZone.confirmLink");

  return (
    <main className="hero-grid flex min-h-screen items-center justify-center px-5 py-12">
      <section className="w-full max-w-md rounded-[1.75rem] border border-zinc-800/80 bg-[#121214]/95 px-6 py-8 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl md:px-8 md:py-10">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.22em] text-rose-500">{t("eyebrow")}</p>
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-50">{t("title")}</h1>
            <p className="text-sm leading-relaxed text-[#8f98a6]">{t("subtitle")}</p>
          </div>
          <LanguageSwitcher />
        </div>
        <ConfirmDeletionLinkForm />
      </section>
    </main>
  );
}
