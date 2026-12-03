"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { queryKeys } from "@core/query";
import type { SaveStaff, StaffDirectory } from "../schemas/staff.schema";

export function useStaff(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.admin.staff(), enabled, queryFn: () => apiFetch<StaffDirectory>("/api/admin/staff") });
}

export function useSaveStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveStaff) => apiFetch("/api/admin/staff", { method: "POST", json: input }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.admin.staff() }),
  });
}
