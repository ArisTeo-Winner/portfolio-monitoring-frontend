"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sortPortfolios } from "../model/portfolio.rules";
import type { CreatePortfolioRequest, Portfolio, UpdatePortfolioRequest } from "../model/portfolio.types";
import { portfoliosApi } from "./portfolios.api";

export const portfoliosQueryKey = ["portfolios"] as const;

export function usePortfolios() {
  return useQuery({
    queryKey: portfoliosQueryKey,
    queryFn: () => portfoliosApi.list(),
    select: (items) => sortPortfolios(items),
  });
}

type Snapshot = { previous: Portfolio[] | undefined };

/**
 * Mutations for the workspace manager. Edits, reorder, default and delete are
 * optimistic (ADR-0052 §3.2) and roll back on error; every one re-syncs the
 * list from the server when it settles. Create is not optimistic: the dialog
 * keeps a spinner until the server answers, then navigates to the new portfolio.
 */
export function usePortfolioMutations() {
  const queryClient = useQueryClient();

  async function optimistic(apply: (list: Portfolio[]) => Portfolio[]): Promise<Snapshot> {
    await queryClient.cancelQueries({ queryKey: portfoliosQueryKey });
    const previous = queryClient.getQueryData<Portfolio[]>(portfoliosQueryKey);
    if (previous) queryClient.setQueryData<Portfolio[]>(portfoliosQueryKey, apply(previous));
    return { previous };
  }
  const rollback = (_e: unknown, _v: unknown, ctx: Snapshot | undefined) => {
    if (ctx?.previous) queryClient.setQueryData(portfoliosQueryKey, ctx.previous);
  };
  const resync = () => queryClient.invalidateQueries({ queryKey: portfoliosQueryKey });

  const create = useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: CreatePortfolioRequest; idempotencyKey: string }) =>
      portfoliosApi.create(body, idempotencyKey),
    onSuccess: (created) => {
      queryClient.setQueryData<Portfolio[]>(portfoliosQueryKey, (list) =>
        list && !list.some((p) => p.id === created.id) ? [...list, created] : list,
      );
    },
    onSettled: resync,
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdatePortfolioRequest }) => portfoliosApi.update(id, body),
    onMutate: ({ id, body }) => optimistic((list) => list.map((p) => (p.id === id ? { ...p, ...body } : p))),
    onError: rollback,
    onSettled: resync,
  });

  const reorder = useMutation({
    mutationFn: (ids: string[]) => portfoliosApi.reorder(ids),
    onMutate: (ids) =>
      optimistic((list) => list.map((p) => ({ ...p, sortOrder: Math.max(0, ids.indexOf(p.id)) }))),
    onError: rollback,
    onSettled: resync,
  });

  const setDefault = useMutation({
    mutationFn: (id: string) => portfoliosApi.setDefault(id),
    onMutate: (id) => optimistic((list) => list.map((p) => ({ ...p, isDefault: p.id === id }))),
    onError: rollback,
    onSettled: resync,
  });

  const remove = useMutation({
    mutationFn: (id: string) => portfoliosApi.remove(id),
    onMutate: (id) =>
      optimistic((list) => {
        const victim = list.find((p) => p.id === id);
        const rest = list.filter((p) => p.id !== id);
        // R4: if the default goes, the first remaining one takes over.
        if (victim?.isDefault && rest.length) {
          const first = sortPortfolios(rest)[0];
          return rest.map((p) => ({ ...p, isDefault: p.id === first.id }));
        }
        return rest;
      }),
    onError: rollback,
    onSettled: resync,
  });

  const restore = useMutation({
    mutationFn: (id: string) => portfoliosApi.restore(id),
    onSettled: resync,
  });

  return { create, update, reorder, setDefault, remove, restore };
}

/** Moves `id` one step in `direction` and returns the full new order (PUT /order takes all ids). */
export function moveInOrder(portfolios: readonly Pick<Portfolio, "id">[], id: string, direction: -1 | 1) {
  const ids = portfolios.map((p) => p.id);
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}
