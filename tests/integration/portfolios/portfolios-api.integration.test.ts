import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import { httpPortfoliosApi as api } from "@/features/portfolios/api/portfolios.api";
import { ApiError } from "@/lib/api/problem-details";
import { useSessionStore } from "@/state/session.store";

// ADR-0052 §3.1 contract of /api/v1/me/portfolios, exercised through the real
// HTTP adapter and apiRequest (auth header, ProblemDetails mapping).

const BASE = "http://localhost:8080/api/v1/me/portfolios";
const portfolio = {
  id: "pf-1",
  name: "Crypto",
  icon: { type: "GENERATED" },
  colorToken: 1,
  isDefault: true,
  includeInOverview: true,
  sortOrder: 0,
  createdAt: "2026-12-01T00:00:00Z",
  summary: { marketValue: "1500.00", currency: "USD", change24hPercent: 1.2 },
};

beforeEach(() => {
  sessionStorage.setItem("cpm.accessToken", "test-token");
  useSessionStore.setState({ accessToken: "test-token" });
});

afterEach(() => {
  sessionStorage.removeItem("cpm.accessToken");
  useSessionStore.setState({ accessToken: null });
});

describe("portfolios HTTP adapter", () => {
  it("lists the items of the envelope", async () => {
    server.use(http.get(BASE, () => HttpResponse.json({ items: [portfolio] })));
    await expect(api.list()).resolves.toEqual([portfolio]);
  });

  it("creates with an Idempotency-Key header and the body as sent", async () => {
    let seen: { key: string | null; body: unknown } | null = null;
    server.use(
      http.post(BASE, async ({ request }) => {
        seen = { key: request.headers.get("Idempotency-Key"), body: await request.json() };
        return HttpResponse.json(portfolio, { status: 201 });
      }),
    );
    const body = { name: "Crypto", icon: { type: "GENERATED" as const }, colorToken: 1 };
    await expect(api.create(body, "key-123")).resolves.toMatchObject({ id: "pf-1" });
    expect(seen).toEqual({ key: "key-123", body });
  });

  it("surfaces the ProblemDetails errorCode of a 409", async () => {
    server.use(
      http.post(BASE, () =>
        HttpResponse.json(
          { status: 409, title: "Conflict", errorCode: "PORTFOLIO_NAME_TAKEN", detail: "internal detail" },
          { status: 409, headers: { "Content-Type": "application/problem+json" } },
        ),
      ),
    );
    const error = await api.create({ name: "Crypto", icon: { type: "GENERATED" }, colorToken: 1 }, "k").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.problem?.errorCode).toBe("PORTFOLIO_NAME_TAKEN");
  });

  it("uses the agreed verbs and paths for order, default, delete and restore", async () => {
    const calls: string[] = [];
    server.use(
      http.put(`${BASE}/order`, async ({ request }) => {
        calls.push(`PUT order ${JSON.stringify(await request.json())}`);
        return new HttpResponse(null, { status: 204 });
      }),
      http.put(`${BASE}/default`, async ({ request }) => {
        calls.push(`PUT default ${JSON.stringify(await request.json())}`);
        return new HttpResponse(null, { status: 204 });
      }),
      http.delete(`${BASE}/:id`, ({ params }) => {
        calls.push(`DELETE ${params.id}`);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/:id/restore`, ({ params }) => {
        calls.push(`POST restore ${params.id}`);
        return HttpResponse.json(portfolio);
      }),
    );
    await api.reorder(["b", "a"]);
    await api.setDefault("b");
    await api.remove("pf 1/x");
    await api.restore("pf-1");
    expect(calls).toEqual([
      'PUT order {"ids":["b","a"]}',
      'PUT default {"portfolioId":"b"}',
      "DELETE pf 1/x", // the id is path-encoded, never spliced raw into the URL
      "POST restore pf-1",
    ]);
  });
});
