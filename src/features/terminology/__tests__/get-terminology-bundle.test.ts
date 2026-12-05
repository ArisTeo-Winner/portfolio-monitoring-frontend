import { afterEach, describe, expect, it, vi } from "vitest";
import { getTerminologyBundle } from "../api/get-terminology-bundle";
import { persistSession } from "@/features/auth/lib/session";
import { jsonResponse, makeBundle } from "./fixtures";

describe("getTerminologyBundle (browser → BFF)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls the same-origin BFF without token or cookies (ADR-0051 S3)", async () => {
    // Even with a live session, the public bundle request carries no bearer.
    persistSession("test-access-token");
    const fetchMock = vi.fn(async () => jsonResponse(makeBundle()));
    vi.stubGlobal("fetch", fetchMock);

    const bundle = await getTerminologyBundle({
      locale: "es",
      domain: "portfolio",
      assetClass: "crypto",
    });

    expect(bundle.version).toBe("1.4.0");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "/api/terminology?locale=es&domain=portfolio&assetClass=crypto",
    );
    expect(init.credentials).toBe("omit");
    expect(new Headers(init.headers).has("authorization")).toBe(false);
  });
});
