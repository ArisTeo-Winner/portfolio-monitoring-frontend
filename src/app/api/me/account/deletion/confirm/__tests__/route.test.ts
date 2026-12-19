// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REFRESH_TOKEN_COOKIE } from "@/lib/api/bff-cookies";
import { POST } from "../route";

// Restore only fetch between tests. `vi.unstubAllGlobals()` would also wipe the
// shared localStorage stub that the global test setup relies on.
const realFetch = globalThis.fetch;

// The route proxies to the backend via global fetch; stub it per test. The
// backend origin is irrelevant here — we assert on what the BFF returns.
function stubBackend(status: number, body: unknown, headers?: Record<string, string>) {
  const text = body === undefined ? "" : JSON.stringify(body);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(text, { status, headers })),
  );
}

function call(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/me/account/deletion/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer test-access" },
      body: JSON.stringify(body),
    }),
  );
}

describe("POST /api/me/account/deletion/confirm", () => {
  afterEach(() => vi.stubGlobal("fetch", realFetch));

  it("forwards DELETION_PENDING and drops the refresh cookie on success", async () => {
    stubBackend(202, { status: "DELETION_PENDING", scheduledFor: "2027-01-01T00:00:00Z", gracePeriodDays: 14 });

    const response = await call({ code: "123456" });

    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ scheduledFor: "2027-01-01T00:00:00Z", gracePeriodDays: 14 });
    // cpm.rt is cleared in the same response → atomic client teardown.
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${REFRESH_TOKEN_COOKIE}=`);
    expect(setCookie).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
  });

  it("never leaks traceId/detail on a backend error", async () => {
    stubBackend(400, {
      type: "about:blank",
      status: 400,
      detail: "Code 7f3a invalid for user 42",
      traceId: "abc-123-trace",
      errorCode: "ACCOUNT_DELETION_CODE_INVALID",
      errors: ["attemptsRemaining=2"],
    });

    const response = await call({ code: "000000" });

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload).toEqual({
      status: 400,
      errorCode: "ACCOUNT_DELETION_CODE_INVALID",
      errors: ["attemptsRemaining=2"],
    });
    expect(payload).not.toHaveProperty("traceId");
    expect(payload).not.toHaveProperty("detail");
    // No cookie is dropped on a failed confirm.
    expect(response.headers.get("set-cookie") ?? "").not.toContain(REFRESH_TOKEN_COOKIE);
  });

  it("rejects a request with no code without calling the backend", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const response = await call({});

    expect(response.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("maps an unreachable backend to a controlled 503", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );

    const response = await call({ code: "123456" });

    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("stack");
  });
});
