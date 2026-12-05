// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeBundle } from "@/features/terminology/__tests__/fixtures";
import {
  TerminologyUnavailableError,
  terminologyClient,
} from "@/features/terminology/server/terminology-client";
import { GET } from "../route";

// The route reads terminologyClient.getBundle at call time, so a spy on the
// process-wide instance is enough; no upstream request is ever made.
const getBundle = vi.spyOn(terminologyClient, "getBundle");

function call(query: string) {
  return GET(new NextRequest(`http://localhost/api/terminology?${query}`));
}

describe("GET /api/terminology", () => {
  afterEach(() => getBundle.mockReset());

  it("returns the bundle with the service cache policy for fresh data", async () => {
    getBundle.mockResolvedValue({ bundle: makeBundle(), source: "live" });

    const response = await call("locale=es&domain=portfolio&assetClass=crypto");

    expect(response.status).toBe(200);
    expect(getBundle).toHaveBeenCalledWith({
      locale: "es",
      domain: "portfolio",
      assetClass: "crypto",
    });
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=300, stale-while-revalidate=86400",
    );
    expect(response.headers.get("x-terminology-source")).toBe("live");
    expect((await response.json()).version).toBe("1.4.0");
  });

  it("caches fallback copies briefly", async () => {
    getBundle.mockResolvedValue({ bundle: makeBundle(), source: "snapshot" });

    const response = await call("locale=en&domain=reporting");

    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
  });

  it.each([
    ["missing domain", "locale=es"],
    ["unknown locale", "locale=fr&domain=portfolio"],
    ["unknown asset class", "locale=es&domain=portfolio&assetClass=forex"],
    ["region is fixed by the BFF", "locale=es&domain=portfolio&region=US"],
    ["unknown parameter", "locale=es&domain=portfolio&level=advanced"],
    ["repeated parameter", "locale=es&locale=en&domain=portfolio"],
  ])("rejects %s with a controlled 400", async (_label, query) => {
    const response = await call(query);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_terminology_context",
    });
    expect(getBundle).not.toHaveBeenCalled();
  });

  it("maps an unavailable service with no fallback to a controlled 503", async () => {
    getBundle.mockRejectedValue(
      new TerminologyUnavailableError("TERMINOLOGY_UNAVAILABLE"),
    );

    const response = await call("locale=es&domain=portfolio");

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ error: "terminology_unavailable" });
  });
});
