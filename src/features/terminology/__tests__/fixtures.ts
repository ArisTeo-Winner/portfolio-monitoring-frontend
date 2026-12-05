import type { TerminologyBundle } from "../contract";

export function makeBundle(
  overrides: Partial<TerminologyBundle> = {},
): TerminologyBundle {
  return {
    version: "1.4.0",
    context: {
      locale: "es",
      region: "MX",
      domain: "portfolio",
      assetClass: null,
      level: "default",
    },
    terms: {
      "fin.pnl.allTime": {
        label: "Ganancia/pérdida total",
        short: "G/P total",
        definition: "Resultado acumulado desde la primera operación.",
        conceptVersion: "2.0.0",
        status: "approved",
        replacedBy: null,
        resolvedFrom: {
          locale: "es",
          region: null,
          assetClass: null,
          level: null,
        },
      },
    },
    ...overrides,
  };
}

export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

export function problemResponse(
  status: number,
  errorCode: string,
  headers: Record<string, string> = {},
) {
  return new Response(
    JSON.stringify({
      type: "about:blank",
      title: "x",
      status,
      errorCode,
      traceId: "trace-123",
    }),
    {
      status,
      headers: { "content-type": "application/problem+json", ...headers },
    },
  );
}
