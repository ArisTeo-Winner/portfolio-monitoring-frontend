"use client";

import { useEffect, useMemo } from "react";
import { Controller, useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import {
  MAX_NAME_LENGTH,
  MAX_PORTFOLIOS,
  PORTFOLIO_COLORS,
  PORTFOLIO_EMOJIS,
  portfolioFormSchema,
  type PortfolioFormValues,
} from "../model/portfolio.rules";
import type { PortfolioIcon } from "../model/portfolio.types";
import { radioGroupKeys } from "./a11y-primitives";
import { PortfolioAvatar } from "./portfolio-avatar";

export const primaryButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0e7a4f] px-4 text-sm font-semibold text-white transition hover:bg-[#11945f] disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#5b6575] px-4 text-sm font-medium text-white transition hover:bg-[#1b2028] disabled:opacity-50";
const inputClass =
  "h-11 w-full rounded-xl border border-[#5b6575] bg-[#0f1217] px-3 text-base text-white placeholder:text-[#9aa6b6] focus:border-[#17c784] focus:outline-none";

export type ServerFieldError = "taken" | "limitReached" | "generic" | null;

/** Shared by create (step 2) and edit. Name rules: R1; icon and color: R11. */
export function PortfolioForm({
  initial,
  previewId,
  takenNames,
  submitLabel,
  busy,
  serverError,
  onSubmit,
}: {
  initial: PortfolioFormValues;
  previewId: string;
  takenNames: string[];
  submitLabel: string;
  busy: boolean;
  serverError: ServerFieldError;
  onSubmit: (values: PortfolioFormValues) => void;
}) {
  const t = useTranslations("portfolioWorkspaces.form");
  const tColors = useTranslations("portfolioWorkspaces.colors");
  const resolver = useMemo(() => safeParseResolver(portfolioFormSchema(takenNames)), [takenNames]);
  const { control, handleSubmit, register, watch, formState, trigger } = useForm<PortfolioFormValues>({
    resolver,
    mode: "onChange",
    defaultValues: initial,
  });

  // A 409 from the server adds the submitted name to takenNames: show it on the field at once.
  const { isSubmitted } = formState;
  useEffect(() => {
    if (isSubmitted) void trigger("name");
  }, [resolver, isSubmitted, trigger]);

  const name = watch("name") ?? "";
  const icon = watch("icon");
  const colorToken = watch("colorToken");
  const errorKey = formState.errors.name?.message ?? (serverError && serverError !== "generic" ? serverError : null);
  const nameError = errorKey ? t(`errors.${errorKey}` as "errors.tooLong", { max: errorKey === "limitReached" ? MAX_PORTFOLIOS : MAX_NAME_LENGTH }) : null;

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={handleSubmit(onSubmit)}>
      <div className="flex items-end gap-4">
        <div className="flex flex-1 flex-col gap-1.5">
          <label className="text-[13px] font-semibold text-[#9aa6b6]" htmlFor="portfolio-name">{t("name")}</label>
          <input
            aria-describedby="portfolio-name-help"
            aria-invalid={nameError ? true : undefined}
            className={inputClass}
            data-autofocus=""
            data-testid="portfolio-name-input"
            id="portfolio-name"
            maxLength={MAX_NAME_LENGTH + 10}
            onFocus={(e) => e.currentTarget.select()}
            {...register("name")}
          />
          {nameError ? (
            <p className="text-[13px] text-[#ff7a7a]" id="portfolio-name-help" role="alert">{nameError}</p>
          ) : (
            <p className="text-xs text-[#9aa6b6]" id="portfolio-name-help">
              {t("nameHint", { count: name.trim().length, max: MAX_NAME_LENGTH })}
            </p>
          )}
        </div>
        <div className="pb-6">
          <PortfolioAvatar portfolio={{ id: previewId, icon, colorToken }} size={56} />
        </div>
      </div>

      <Controller
        control={control}
        name="icon"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-[#9aa6b6]">
              {t("icon")} <span className="font-normal">{t("optional")}</span>
            </legend>
            <div aria-label={t("icon")} className="flex flex-wrap gap-2" onKeyDown={radioGroupKeys} role="radiogroup">
              {([{ type: "GENERATED" }, ...PORTFOLIO_EMOJIS.map((emoji) => ({ type: "EMOJI", emoji }))] as PortfolioIcon[]).map((option) => {
                const selected = isSameIcon(option, field.value);
                return (
                  <button
                    aria-checked={selected}
                    aria-label={option.type === "EMOJI" ? t("emoji", { emoji: option.emoji }) : t("generated")}
                    className={cn(
                      "grid h-11 w-11 place-items-center rounded-xl border-2 transition hover:bg-[#1b2028]",
                      selected ? "border-[#17c784] bg-[#15181e]" : "border-[#5b6575]",
                    )}
                    key={option.type === "EMOJI" ? option.emoji : "generated"}
                    onClick={() => field.onChange(option)}
                    role="radio"
                    tabIndex={selected ? 0 : -1}
                    type="button"
                  >
                    {option.type === "EMOJI" ? (
                      <span aria-hidden="true" className="text-xl">{option.emoji}</span>
                    ) : (
                      <PortfolioAvatar portfolio={{ id: previewId, icon: option, colorToken }} size={28} />
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      />

      <Controller
        control={control}
        name="colorToken"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold text-[#9aa6b6]">
              {t("color")} <span className="font-normal">{t("optional")}</span>
            </legend>
            <div aria-label={t("color")} className="flex flex-wrap gap-1" onKeyDown={radioGroupKeys} role="radiogroup">
              {Object.entries(PORTFOLIO_COLORS).map(([token, hex]) => {
                const value = Number(token);
                const selected = field.value === value;
                const label = tColors(token as "1");
                return (
                  <button
                    aria-checked={selected}
                    aria-label={label}
                    className="grid h-11 w-11 place-items-center rounded-full"
                    key={token}
                    onClick={() => field.onChange(value)}
                    role="radio"
                    tabIndex={selected ? 0 : -1}
                    title={label}
                    type="button"
                  >
                    {/* 36px swatch inside a 44px hit area */}
                    <span
                      aria-hidden="true"
                      className={cn("h-9 w-9 rounded-full border-2", selected ? "border-white ring-2 ring-inset ring-[#111317]" : "border-transparent")}
                      style={{ background: hex }}
                    />
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
      />

      {serverError === "generic" ? <p className="text-[13px] text-[#ff7a7a]" role="alert">{t("errors.generic")}</p> : null}

      <button className={primaryButton} data-testid="portfolio-form-submit" disabled={busy || !!formState.errors.name} type="submit">
        {busy ? <Loader2 aria-hidden="true" className="h-[18px] w-[18px] animate-spin" /> : null}
        {busy ? t("saving") : submitLabel}
      </button>
    </form>
  );
}

/**
 * @hookform/resolvers 3.x only recognises zod 3 errors and rethrows zod 4 ones,
 * so the schema is applied with safeParse and the issues mapped by hand.
 */
function safeParseResolver(schema: ReturnType<typeof portfolioFormSchema>): Resolver<PortfolioFormValues> {
  return (values) => {
    const result = schema.safeParse(values);
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? "root");
      errors[field] ??= { type: issue.code, message: issue.message };
    }
    return { values: {}, errors: errors as FieldErrors<PortfolioFormValues> };
  };
}

function isSameIcon(a: PortfolioIcon, b: PortfolioIcon | undefined) {
  if (!b || a.type !== b.type) return false;
  return a.type === "GENERATED" || (b.type === "EMOJI" && a.emoji === b.emoji);
}
