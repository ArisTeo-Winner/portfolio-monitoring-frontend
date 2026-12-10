import { apiRequest, apiUpload } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import type { ImportJob } from "@/features/import/types/import.types";

/**
 * ADR-0052 FDR-14: the portfolio the imported rows land in, as the multipart
 * field `portfolioId`. Omitted = the user's default portfolio (transition).
 */
function withTargetPortfolio(formData: FormData, portfolioId?: string) {
  if (portfolioId) formData.append("portfolioId", portfolioId);
  return formData;
}

/**
 * Channel 1 — GBM monthly account statement (MXN). A single PDF per month;
 * the multipart field name is `file`. Returns one async job.
 */
export function uploadMonthlyStatement(file: File, portfolioId?: string) {
  const formData = new FormData();
  formData.append("file", file);
  withTargetPortfolio(formData, portfolioId);

  return apiUpload<ImportJob>(endpoints.brokerImport.statements, formData, {
    method: "POST",
    auth: true,
  });
}

/**
 * Channel 2 — DriveWealth trade confirmations (USD). One or more PDFs, one per
 * trading day; the multipart field name is `files` (repeated per file). Returns
 * one async job per file.
 */
export function uploadDriveWealthConfirmations(files: File[], portfolioId?: string) {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  withTargetPortfolio(formData, portfolioId);

  return apiUpload<ImportJob[]>(endpoints.brokerImport.drivewealthConfirmations, formData, {
    method: "POST",
    auth: true,
  });
}

/**
 * Uploads 1..N PDFs for broker auto-detection. Returns 202 with one job per
 * file. The multipart field name is `files` (repeated per file); the browser
 * sets the multipart Content-Type/boundary itself (see apiUpload).
 */
export function uploadBrokerDocuments(files: File[], portfolioId?: string) {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  withTargetPortfolio(formData, portfolioId);

  return apiUpload<ImportJob[]>(endpoints.brokerImport.upload, formData, {
    method: "POST",
    auth: true,
  });
}

/** Polls a single import job's current state. */
export function getImportJob(jobId: string) {
  return apiRequest<ImportJob>(endpoints.brokerImport.job(jobId), { auth: true });
}

/** Lists the authenticated user's recent import jobs (newest first). */
export function listImportJobs() {
  return apiRequest<ImportJob[]>(endpoints.brokerImport.jobs, { auth: true });
}

/** Re-queues a job that reached DEAD_LETTER. Returns the re-queued job. */
export function retryImportJob(jobId: string) {
  return apiRequest<ImportJob>(endpoints.brokerImport.retry(jobId), {
    method: "POST",
    auth: true,
  });
}
