"use client";

import { useLocale, useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * ADR-0048: switches the UI language while keeping the user on the same page.
 * `usePathname`/`useRouter` come from the locale-aware navigation so the current
 * path is preserved and only the locale segment changes.
 */
export function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("languageSwitcher");

  function switchTo(next: (typeof routing.locales)[number]) {
    if (next === locale) return;
    router.replace(pathname, { locale: next });
  }

  return (
    <div
      aria-label={t("label")}
      className="inline-flex items-center rounded-lg border border-[#232931] bg-[#0f1116] p-0.5"
      role="group"
    >
      {routing.locales.map((code) => {
        const active = code === locale;
        return (
          <button
            aria-pressed={active}
            className={[
              "rounded-md px-2 py-1 text-xs font-semibold uppercase tracking-[0.08em] transition",
              active ? "bg-[#19c37d] text-[#04120c]" : "text-[#9aa4b2] hover:text-white",
            ].join(" ")}
            key={code}
            onClick={() => switchTo(code)}
            suppressHydrationWarning
            type="button"
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
