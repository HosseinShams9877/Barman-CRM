/**
 * hook انواع حساب — خواندن عمومی برای فرم‌ها/فیلترها (فاز ۱۰).
 *
 * GET /api/account-types با مجوز customers.view؛ مدیریت در useAdmin.
 */
"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@core/api";
import { ApiError } from "@core/errors";
import { queryKeys } from "@core/query";

/** نوع حساب در پاسخ API. */
export type AccountTypeOption = {
  key: string;
  label: string;
  sort: number;
  requiresName: boolean;
  system: boolean;
  usageCount: number;
};

/** GET /api/account-types — گزینه‌های نوع حساب برای فرم/فیلتر. */
export function useAccountTypeOptionsQuery(enabled = true) {
  return useQuery<{ items: AccountTypeOption[] }, ApiError>({
    queryKey: queryKeys.customers.accountTypes(),
    enabled,
    queryFn: () => apiFetch<{ items: AccountTypeOption[] }>("/api/account-types"),
  });
}
