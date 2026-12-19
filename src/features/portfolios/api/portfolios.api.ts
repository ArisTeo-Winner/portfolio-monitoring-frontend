import { apiRequest } from "@/lib/api/client";
import { endpoints } from "@/lib/api/endpoints";
import { features } from "@/lib/config/features";
import type {
  CreatePortfolioRequest,
  Portfolio,
  PortfolioListResponse,
  UpdatePortfolioRequest,
} from "../model/portfolio.types";
import { mockPortfoliosApi } from "../mock/mock-portfolios-api";

/** Port for `/api/v1/me/portfolios` (ADR-0052 §3.1). Two adapters: HTTP and the F2 in-browser mock. */
export type PortfoliosApi = {
  list(): Promise<Portfolio[]>;
  /** R12: the same `idempotencyKey` never creates two portfolios. */
  create(body: CreatePortfolioRequest, idempotencyKey: string): Promise<Portfolio>;
  update(id: string, body: UpdatePortfolioRequest): Promise<Portfolio>;
  reorder(ids: string[]): Promise<void>;
  setDefault(id: string): Promise<void>;
  /** Soft delete (R8). */
  remove(id: string): Promise<void>;
  /** Undo of a soft delete. */
  restore(id: string): Promise<Portfolio>;
};

export const httpPortfoliosApi: PortfoliosApi = {
  async list() {
    const res = await apiRequest<PortfolioListResponse>(endpoints.portfolios.list, { auth: true });
    return res.items;
  },
  create(body, idempotencyKey) {
    return apiRequest<Portfolio>(endpoints.portfolios.list, {
      auth: true,
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
    });
  },
  update(id, body) {
    return apiRequest<Portfolio>(endpoints.portfolios.byId(id), { auth: true, method: "PATCH", body });
  },
  async reorder(ids) {
    await apiRequest<void>(endpoints.portfolios.order, { auth: true, method: "PUT", body: { ids } });
  },
  async setDefault(id) {
    await apiRequest<void>(endpoints.portfolios.default, { auth: true, method: "PUT", body: { portfolioId: id } });
  },
  async remove(id) {
    await apiRequest<void>(endpoints.portfolios.byId(id), { auth: true, method: "DELETE" });
  },
  restore(id) {
    return apiRequest<Portfolio>(endpoints.portfolios.restore(id), { auth: true, method: "POST" });
  },
};

export const portfoliosApi: PortfoliosApi = features.portfoliosApiMock ? mockPortfoliosApi : httpPortfoliosApi;
