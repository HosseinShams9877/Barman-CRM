"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import { invalidateInventory } from "../queries/invalidations";
import type { ChangeStockExit, CreateStockExit, StockExitWarehouse } from "../schemas/stock-exit.schema";
import type { StockExitRow } from "../types/stock-exit.types";

export function useStockExits(warehouse: StockExitWarehouse, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.stock.exits(warehouse), enabled,
    queryFn: () => apiFetch<{ items: StockExitRow[] }>(`/api/stock/exits?warehouse=${warehouse}`),
  });
}

export function useSaveStockExit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (operation: { draft: CreateStockExit } | { id: string; command: ChangeStockExit }) =>
      "id" in operation
        ? apiFetch<StockExitRow>(`/api/stock/exits/${encodeURIComponent(operation.id)}`, { method: "PATCH", json: operation.command })
        : apiFetch<StockExitRow>("/api/stock/exits", { method: "POST", json: operation.draft }),
    onSuccess: () => {
      invalidateInventory(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    },
  });
}
