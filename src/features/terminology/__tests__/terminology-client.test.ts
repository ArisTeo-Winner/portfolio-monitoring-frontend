import { describe, expect, it, vi } from "vitest";
import { parseTerminologyBundle } from "../contract";
import {
  TerminologyUnavailableError,
  buildTerminologyUrl,
  createTerminologyClient,
} from "../server/terminology-client";
import { jsonResponse, makeBundle, problemResponse } from "./fixtures";

const BASE = "http://api.test";
const QUERY = { locale: "es", domain: "portfolio" } as const;
const URL_ES_PORTFOLIO = `${BASE}/api/v1/terminology?locale=es&domain=portfolio&region=MX`;

function setup(
  responses: Array<Response | Error>,
  opts: { snapshot?: ReturnType<typeof makeBundle> | null } = {},
) {
  let clock = 1_000_000;
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    if (next instanceof Error) throw next;
    return next;
  });
  const warn = vi.fn();
  const client = createTerminologyClient({
    fetch: fetchMock as unknown as typeof fetch,
    now: () => clock,
    baseUrl: BASE,
    snapshot: () => opts.snapshot ?? null,
    warn,
  });
  return {
    client,
    fetchMock,
    warn,
    advance: (ms: number) => {
      clock += ms;
    },
    headersOf: (call: number) =>
      fetchMock.mock.calls[call][1]?.headers as Record<string, string>,
  };
}

describe("buildTerminologyUrl", () => {
  it("always sends region=MX in a fixed order", () => {
    expect(buildTerminologyUrl(BASE, QUERY)).toBe(URL_ES_PORTFOLIO);
    expect(
      buildTerminologyUrl(BASE, {
        locale: "en",
        domain: "transactions",
        assetClass: "crypto",
      }),
    ).toBe(
      `${BASE}/api/v1/terminology?locale=en&domain=transactions&region=MX&assetClass=crypto`,
    );
  });

  it("ignores anything outside the allowlist", () => {
    const query = {
      ...QUERY,
      level: "advanced",
      region: "US",
    } as unknown as typeof QUERY;
    expect(buildTerminologyUrl(BASE, query)).toBe(URL_ES_PORTFOLIO);
  });
});

describe("createTerminologyClient", () => {
  it("returns a live bundle and caches it within max-age", async () => {
    const { client, fetchMock, advance } = setup([
      jsonResponse(makeBundle(), { headers: { etag: '"tv-1.4.0-a"' } }),
    ]);

    const first = await client.getBundle(QUERY);
    expect(first.source).toBe("live");
    expect(first.bundle.version).toBe("1.4.0");
    expect(fetchMock).toHaveBeenCalledWith(
      URL_ES_PORTFOLIO,
      expect.objectContaining({ cache: "no-store" }),
    );

    advance(299_000);
    const second = await client.getBundle(QUERY);
    expect(second.source).toBe("cache");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("revalidates with If-None-Match after max-age and keeps the copy on 304", async () => {
    const { client, fetchMock, advance, headersOf } = setup([
      jsonResponse(makeBundle(), { headers: { etag: '"tv-1.4.0-a"' } }),
      new Response(null, { status: 304, headers: { etag: '"tv-1.4.0-a"' } }),
    ]);

    await client.getBundle(QUERY);
    advance(301_000);
    const result = await client.getBundle(QUERY);

    expect(result.source).toBe("revalidated");
    expect(result.bundle.version).toBe("1.4.0");
    expect(headersOf(1)["if-none-match"]).toBe('"tv-1.4.0-a"');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // 304 restarts max-age.
    advance(100_000);
    expect((await client.getBundle(QUERY)).source).toBe("cache");
  });

  it("shares one upstream request between concurrent callers (single-flight)", async () => {
    let release!: (r: Response) => void;
    const fetchMock = vi.fn(
      () => new Promise<Response>((resolve) => (release = resolve)),
    );
    const client = createTerminologyClient({
      fetch: fetchMock as unknown as typeof fetch,
      baseUrl: BASE,
      snapshot: () => null,
      warn: () => {},
    });

    const calls = Promise.all([
      client.getBundle(QUERY),
      client.getBundle(QUERY),
      client.getBundle(QUERY),
    ]);
    release(jsonResponse(makeBundle()));
    const results = await calls;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.source)).toEqual(["live", "live", "live"]);
  });

  it("keeps separate cache entries per context", async () => {
    const enBundle = makeBundle({
      context: { ...makeBundle().context, locale: "en" },
    });
    const { client, fetchMock } = setup([
      jsonResponse(makeBundle()),
      jsonResponse(enBundle),
    ]);

    await client.getBundle(QUERY);
    await client.getBundle({ locale: "en", domain: "portfolio" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("serves the last good copy on 503 and logs only errorCode/traceId", async () => {
    const { client, warn, advance } = setup([
      jsonResponse(makeBundle()),
      problemResponse(503, "TERMINOLOGY_UNAVAILABLE"),
    ]);

    await client.getBundle(QUERY);
    advance(301_000);
    const result = await client.getBundle(QUERY);

    expect(result.source).toBe("stale");
    expect(warn).toHaveBeenCalledTimes(1);
    const message = warn.mock.calls[0][0] as string;
    expect(message).toContain("status=503");
    expect(message).toContain("errorCode=TERMINOLOGY_UNAVAILABLE");
    expect(message).toContain("traceId=trace-123");
    expect(message).not.toContain("Ganancia");
  });

  it("falls back to the build snapshot when nothing is cached", async () => {
    const snapshot = makeBundle({ version: "1.3.0" });
    const { client } = setup([new TypeError("fetch failed")], { snapshot });

    const result = await client.getBundle(QUERY);

    expect(result.source).toBe("snapshot");
    expect(result.bundle.version).toBe("1.3.0");
  });

  it("throws TerminologyUnavailableError with the errorCode when there is no fallback", async () => {
    const { client } = setup([problemResponse(503, "TERMINOLOGY_UNAVAILABLE")]);

    await expect(client.getBundle(QUERY)).rejects.toMatchObject({
      name: "TerminologyUnavailableError",
      errorCode: "TERMINOLOGY_UNAVAILABLE",
    });
  });

  it("does not trust unknown errorCodes in a problem body", async () => {
    const { client } = setup([problemResponse(500, "SOMETHING_ELSE")]);

    const error = await client.getBundle(QUERY).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TerminologyUnavailableError);
    expect((error as TerminologyUnavailableError).errorCode).toBeNull();
  });

  it("honours Retry-After on 429 and makes no upstream calls until it elapses", async () => {
    const { client, fetchMock, advance } = setup([
      jsonResponse(makeBundle()),
      problemResponse(429, "TERMINOLOGY_RATE_LIMIT_EXCEEDED", {
        "retry-after": "30",
      }),
      jsonResponse(makeBundle({ version: "1.5.0" })),
    ]);

    await client.getBundle(QUERY);
    advance(301_000);
    expect((await client.getBundle(QUERY)).source).toBe("stale");

    advance(20_000);
    expect((await client.getBundle(QUERY)).source).toBe("stale");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    advance(11_000);
    const recovered = await client.getBundle(QUERY);
    expect(recovered.source).toBe("live");
    expect(recovered.bundle.version).toBe("1.5.0");
  });

  it("treats a major version other than 1 as a contract error", async () => {
    const { client, warn } = setup([
      jsonResponse({ ...makeBundle(), version: "2.0.0" }),
    ]);

    await expect(client.getBundle(QUERY)).rejects.toBeInstanceOf(
      TerminologyUnavailableError,
    );
    expect(warn.mock.calls[0][0]).toContain("body violates contract v1");
  });

  it("rejects a bundle with a non-servable term status", async () => {
    const bad = makeBundle();
    (bad.terms["fin.pnl.allTime"] as { status: string }).status = "draft";
    const { client } = setup([jsonResponse(bad)], {
      snapshot: makeBundle({ version: "1.3.0" }),
    });

    const result = await client.getBundle(QUERY);
    expect(result.source).toBe("snapshot");
  });

  it("falls back on timeout or network failure", async () => {
    const { client, advance } = setup([
      jsonResponse(makeBundle()),
      new DOMException("timeout", "TimeoutError"),
    ]);

    await client.getBundle(QUERY);
    advance(301_000);
    expect((await client.getBundle(QUERY)).source).toBe("stale");
  });
});

describe("parseTerminologyBundle", () => {
  it("accepts a valid bundle and tolerates additive fields", () => {
    expect(
      parseTerminologyBundle({ ...makeBundle(), newField: 1 }),
    ).not.toBeNull();
  });

  it("rejects a bad concept key", () => {
    const bundle = makeBundle();
    expect(
      parseTerminologyBundle({
        ...bundle,
        terms: { "pnl.allTime": bundle.terms["fin.pnl.allTime"] },
      }),
    ).toBeNull();
  });
});

describe("createTerminologyClient — transport hygiene", () => {
  it("sends no Authorization or Cookie upstream (ADR-0051 S3)", async () => {
    const { client, headersOf } = setup([jsonResponse(makeBundle())]);
    await client.getBundle(QUERY);
    const sent = Object.keys(headersOf(0)).map((h) => h.toLowerCase());
    expect(sent).not.toContain("authorization");
    expect(sent).not.toContain("cookie");
  });

  it("tolerates a 400 without a problem+json body (container-level rejection)", async () => {
    const html = new Response("<html><body>Bad Request</body></html>", {
      status: 400,
      headers: { "content-type": "text/html" },
    });
    const { client, warn } = setup([html]);

    await expect(client.getBundle(QUERY)).rejects.toMatchObject({
      errorCode: null,
    });
    expect(warn.mock.calls[0][0]).toContain("status=400");
    expect(warn.mock.calls[0][0]).not.toContain("<html>");
  });
});
