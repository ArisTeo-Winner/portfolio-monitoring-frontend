import { beforeEach, describe, expect, it, vi } from "vitest";

const apiUpload = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiUpload: (...a: unknown[]) => apiUpload(...a), apiRequest: vi.fn() }));

import { uploadBrokerDocuments, uploadDriveWealthConfirmations, uploadMonthlyStatement } from "../import-broker-documents";

const pdf = () => new File(["%PDF"], "a.pdf", { type: "application/pdf" });
const form = () => apiUpload.mock.calls[0][1] as FormData;

describe("import uploads carry the target portfolio (ADR-0052 FDR-14)", () => {
  beforeEach(() => apiUpload.mockReset().mockResolvedValue([]));

  it("adds portfolioId as a multipart field", async () => {
    await uploadMonthlyStatement(pdf(), "pf-1");
    expect(form().get("portfolioId")).toBe("pf-1");
  });

  it("adds it once for multi-file uploads", async () => {
    await uploadDriveWealthConfirmations([pdf(), pdf()], "pf-1");
    expect(form().getAll("portfolioId")).toEqual(["pf-1"]);
    expect(form().getAll("files")).toHaveLength(2);
  });

  it("omits it without a target", async () => {
    await uploadBrokerDocuments([pdf()]);
    expect(form().has("portfolioId")).toBe(false);
  });
});
