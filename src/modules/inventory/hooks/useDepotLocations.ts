"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import type { DepotLocationCommand, DepotLocationInput, DepotLocationRow } from "../schemas/depot-location.schema";

export function useDepotLocations(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.stock.locations(), enabled,
    queryFn: () => apiFetch<{ items: DepotLocationRow[] }>("/api/stock/locations"),
  });
}

export function useSaveDepotLocation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (operation: { create: DepotLocationInput } | DepotLocationCommand) =>
      apiFetch<DepotLocationRow>("/api/stock/locations", "create" in operation
        ? { method: "POST", json: operation.create }
        : { method: "PATCH", json: operation }),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.stock.locations() }),
  });
}
