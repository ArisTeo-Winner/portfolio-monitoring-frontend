import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let accessToken = "old-token";
const tryRefreshSession = vi.fn();
vi.mock("@/features/auth/lib/session", () => ({ readSession: () => ({ accessToken }) }));
vi.mock("@/lib/api/client", () => ({ tryRefreshSession: () => tryRefreshSession() }));

import { callDeletionBff } from "../_client";

let fetchMock: ReturnType<typeof vi.spyOn>;

function reply(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

describe("callDeletionBff", () => {
  beforeEach(() => {
    accessToken = "old-token";
    tryRefreshSession.mockReset();
    fetchMock = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetchMock.mockRestore());

  it("renews an expired token once and retries with the new one", async () => {
    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(202, { status: "DELETION_PENDING" }));
    tryRefreshSession.mockImplementation(async () => {
      accessToken = "new-token";
      return true;
    });

    const res = await callDeletionBff("/api/me/account/deletion/confirm", { method: "POST", auth: true, body: { code: "123456" } });

    expect(res.status).toBe(202);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[1][1] as RequestInit & { headers: Record<string, string> }).headers.Authorization).toBe("Bearer new-token");
  });

  it("returns the 401 when the session cannot be renewed", async () => {
    fetchMock.mockResolvedValueOnce(reply(401));
    tryRefreshSession.mockResolvedValue(false);

    const res = await callDeletionBff("/api/me/account/deletion/confirm", { method: "POST", auth: true, body: { code: "123456" } });

    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never refreshes on the anonymous link steps", async () => {
    fetchMock.mockResolvedValueOnce(reply(401));

    const res = await callDeletionBff("/api/auth/account-deletion/cancel", { method: "POST", body: { token: "t" } });

    expect(res.status).toBe(401);
    expect(tryRefreshSession).not.toHaveBeenCalled();
  });
});
