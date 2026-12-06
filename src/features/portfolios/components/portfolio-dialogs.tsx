"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FileUp, Link2, PencilLine } from "lucide-react";
import { ApiError } from "@/lib/api/problem-details";
import { cn } from "@/lib/utils/cn";
import { suggestColorToken, suggestPortfolioName, type PortfolioFormValues } from "../model/portfolio.rules";
import { PORTFOLIO_ERROR_CODES, type Portfolio } from "../model/portfolio.types";
import { WorkspaceDialog } from "./a11y-primitives";
import { PortfolioForm, primaryButton, secondaryButton, type ServerFieldError } from "./portfolio-form";

/**
 * Maps a failed save to the form: a 409 name clash becomes a taken name (so the
 * schema keeps flagging it while the user edits), anything else a generic error.
 */
function useServerErrors() {
  const [takenByServer, setTakenByServer] = useState<string[]>([]);
  const [serverError, setServerError] = useState<ServerFieldError>(null);
  const handle = (error: unknown, submittedName: string) => {
    const code = error instanceof ApiError ? error.problem?.errorCode : undefined;
    if (code === PORTFOLIO_ERROR_CODES.nameTaken) {
      setTakenByServer((list) => [...list, submittedName]);
      setServerError(null);
    } else {
      setServerError(code === PORTFOLIO_ERROR_CODES.limitReached ? "limitReached" : "generic");
    }
  };
  return { takenByServer, serverError, reset: () => setServerError(null), handle };
}

// ── Create: step 1 (method) → step 2 (form) ──────────────────────────────────

export function CreatePortfolioDialog({
  portfolios,
  onClose,
  onCreate,
}: {
  portfolios: Portfolio[];
  onClose: () => void;
  /** Resolves with the created portfolio; rejects with the API error. */
  onCreate: (values: PortfolioFormValues, idempotencyKey: string) => Promise<unknown>;
}) {
  const t = useTranslations("portfolioWorkspaces.create");
  const [step, setStep] = useState<"method" | "form">("method");
  const [busy, setBusy] = useState(false);
  const errors = useServerErrors();
  // R12: one key per dialog session, so a retry after a timeout never creates twice.
  const idempotencyKey = useRef(crypto.randomUUID());
  const takenNames = useMemo(() => [...portfolios.map((p) => p.name), ...errors.takenByServer], [portfolios, errors.takenByServer]);
  const [initial] = useState<PortfolioFormValues>(() => ({
    name: suggestPortfolioName(t("suggestedBase"), portfolios),
    icon: { type: "GENERATED" },
    colorToken: suggestColorToken(portfolios),
  }));

  if (step === "method") {
    return (
      <WorkspaceDialog key="method" onClose={onClose} testId="create-portfolio-method" title={t("title")}>
        <div className="flex flex-col gap-3">
          <MethodCard body={t("methodManualBody")} icon={<PencilLine className="h-5 w-5" />} onSelect={() => setStep("form")} primary title={t("methodManual")} />
          <MethodCard body={t("methodExchangeBody")} comingSoon={t("comingSoon")} icon={<Link2 className="h-5 w-5" />} title={t("methodExchange")} />
          <MethodCard body={t("methodCsvBody")} comingSoon={t("comingSoon")} icon={<FileUp className="h-5 w-5" />} title={t("methodCsv")} />
        </div>
      </WorkspaceDialog>
    );
  }

  return (
    <WorkspaceDialog busy={busy} key="form" onBack={() => setStep("method")} onClose={onClose} testId="create-portfolio-form" title={t("title")}>
      <PortfolioForm
        busy={busy}
        initial={initial}
        onSubmit={async (values) => {
          setBusy(true);
          errors.reset();
          try {
            await onCreate(values, idempotencyKey.current);
          } catch (error) {
            errors.handle(error, values.name);
            idempotencyKey.current = crypto.randomUUID(); // a rejected request may be retried with new data
          } finally {
            setBusy(false);
          }
        }}
        previewId="new-portfolio"
        serverError={errors.serverError}
        submitLabel={t("submit")}
        takenNames={takenNames}
      />
    </WorkspaceDialog>
  );
}

function MethodCard({
  icon,
  title,
  body,
  onSelect,
  primary = false,
  comingSoon,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onSelect?: () => void;
  primary?: boolean;
  comingSoon?: string;
}) {
  return (
    <button
      aria-disabled={comingSoon ? true : undefined}
      className={cn(
        "flex items-start gap-4 rounded-xl border p-4 text-left transition",
        comingSoon ? "cursor-not-allowed border-[#262d3d] opacity-70" : primary ? "border-[#17c784] bg-[#15181e] hover:bg-[#1b2028]" : "border-[#5b6575] hover:bg-[#1b2028]",
      )}
      data-autofocus={primary ? "" : undefined}
      onClick={comingSoon ? undefined : onSelect}
      type="button"
    >
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", primary ? "bg-[#17c784] text-[#04140d]" : "bg-[#15181e] text-[#9aa6b6]")}>{icon}</span>
      <span className="flex flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold text-white">
          {title}
          {comingSoon ? <span className="rounded-full bg-[#1b2028] px-2 py-0.5 text-xs font-semibold text-[#9aa6b6]">{comingSoon}</span> : null}
        </span>
        <span className="text-sm text-[#9aa6b6]">{body}</span>
      </span>
    </button>
  );
}

// ── Edit ─────────────────────────────────────────────────────────────────────

export function EditPortfolioDialog({
  portfolio,
  portfolios,
  onClose,
  onSave,
}: {
  portfolio: Portfolio;
  portfolios: Portfolio[];
  onClose: () => void;
  onSave: (values: PortfolioFormValues) => Promise<unknown>;
}) {
  const t = useTranslations("portfolioWorkspaces.edit");
  const [busy, setBusy] = useState(false);
  const errors = useServerErrors();
  const takenNames = useMemo(
    () => [...portfolios.filter((p) => p.id !== portfolio.id).map((p) => p.name), ...errors.takenByServer],
    [portfolios, portfolio.id, errors.takenByServer],
  );
  return (
    <WorkspaceDialog busy={busy} onClose={onClose} testId="edit-portfolio-dialog" title={t("title")}>
      <PortfolioForm
        busy={busy}
        initial={{ name: portfolio.name, icon: portfolio.icon, colorToken: portfolio.colorToken } as PortfolioFormValues}
        onSubmit={async (values) => {
          setBusy(true);
          errors.reset();
          try {
            await onSave(values);
          } catch (error) {
            errors.handle(error, values.name);
          } finally {
            setBusy(false);
          }
        }}
        previewId={portfolio.id}
        serverError={errors.serverError}
        submitLabel={t("submit")}
        takenNames={takenNames}
      />
    </WorkspaceDialog>
  );
}

// ── Delete (R3, R4, R8) ──────────────────────────────────────────────────────

/**
 * The transaction count per portfolio arrives with F1/F3; until then the impact
 * is stated generally and typing the name is always required.
 */
export function DeletePortfolioDialog({
  portfolio,
  onClose,
  onConfirm,
}: {
  portfolio: Portfolio;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useTranslations("portfolioWorkspaces.delete");
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === portfolio.name.trim();
  return (
    <WorkspaceDialog onClose={onClose} testId="delete-portfolio-dialog" title={t("title", { name: portfolio.name })}>
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-6 text-[#9aa6b6]">
          {t("impact")} {t("undoHint")}
          {portfolio.isDefault ? ` ${t("wasDefault")}` : null}
        </p>
        <div className="flex flex-col gap-1.5">
          <label className="text-[13px] font-semibold text-[#9aa6b6]" htmlFor="delete-confirm">{t("confirmLabel", { name: portfolio.name })}</label>
          <input
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-[#5b6575] bg-[#0f1217] px-3 text-base text-white focus:border-[#17c784] focus:outline-none"
            data-autofocus=""
            data-testid="delete-confirm-input"
            id="delete-confirm"
            onChange={(e) => setTyped(e.target.value)}
            value={typed}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={secondaryButton} onClick={onClose} type="button">{t("cancel")}</button>
          <button
            className={cn(primaryButton, "bg-[#ff7a7a] text-[#04140d] hover:bg-[#ff8f8f]")}
            data-testid="delete-confirm-submit"
            disabled={!matches}
            onClick={onConfirm}
            type="button"
          >
            {t("confirm")}
          </button>
        </div>
      </div>
    </WorkspaceDialog>
  );
}
