"use client";

import { useState } from "react";
import { PageHeader } from "@components/shared/PageHeader";
import { Button, Card, DataTable, Dialog } from "@components/ui";
import { EmptyState } from "@components/shared";
import { ErrorState, LoadingState } from "@components/feedback";
import { useToast } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { ApiError } from "@core/errors";
import { formatPhoneFa, formatToman, toFaDigits } from "@core/formatting";
import type { AccountListItem } from "../types/account.types";
import {
  useAccountsQuery,
  useDeactivateAccountMutation,
  useUpdateAccountMutation,
} from "../hooks/useAccounts";
import { useAccountTypeOptionsQuery } from "../hooks/useAccountTypes";
import { phoneKindLabel } from "../constants/phone-kinds";
import { useAccountQuery } from "../hooks/useAccount";
import { AccountForm } from "./AccountForm";

const PAGE_SIZE = 20;

/** تب فهرست: فعال‌ها یا غیرفعال‌ها (فاز ۱۰ — کاهش شلوغی). */
type Tab = "active" | "inactive";

/**
 * لیست حساب‌های مشتری — PHASE_03 §۳.۱ + فاز ۱۰.
 *
 * حساب‌های غیرفعال در تب جدا («غیرفعال‌ها») نمایش داده می‌شوند تا فهرست
 * اصلی شلوغ نشود. فیلتر نوع از جدول داینامیک AccountType خوانده می‌شود.
 * همه حالت‌های query (loading/error/empty) پوشش داده شده‌اند (CD-09).
 */
export function AccountList() {
  const me = useMeQuery();
  const permissions = new Set(me.data?.permissions ?? []);
  const canCreate = permissions.has("customers.create");
  const canEdit = permissions.has("customers.edit");
  const canSeeMoney = permissions.has("money.view");

  const [tab, setTab] = useState<Tab>("active");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AccountListItem | null>(null);
  const toast = useToast();

  const types = useAccountTypeOptionsQuery(Boolean(me.data));
  const query = useAccountsQuery({
    q,
    page,
    pageSize: PAGE_SIZE,
    includeInactive: true,
    active: tab === "active",
    ...(kind ? { kind } : {}),
  });
  const deactivate = useDeactivateAccountMutation();
  const update = useUpdateAccountMutation();

  const openCreate = (): void => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (item: AccountListItem): void => {
    setEditing(item);
    setDialogOpen(true);
  };

  const fail = (err: unknown): void =>
    toast.push(err instanceof ApiError ? err.message : "خطای غیرمنتظره.", "danger");

  const handleDeactivate = (item: AccountListItem): void => {
    deactivate.mutate(item.id, {
      onSuccess: () => toast.push(`حساب «${item.name || item.id}» غیرفعال شد.`, "success"),
      onError: fail,
    });
  };

  const handleActivate = (item: AccountListItem): void => {
    update.mutate(
      { id: item.id, data: { active: true } },
      {
        onSuccess: () => toast.push(`حساب «${item.name || item.id}» فعال شد.`, "success"),
        onError: fail,
      },
    );
  };

  const onSearch = (e: React.FormEvent): void => {
    e.preventDefault();
    setPage(1);
    void query.refetch();
  };

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE)) : 1;

  return (
    <>
      <PageHeader
        icon="users"
        title="مشتریان"
        description="اطلاعات مشتریان و مخاطبان؛ شماره‌های تماس و مشخصات هر حساب را اینجا نگه دارید."
      >
        {canCreate ? (
          <Button onClick={openCreate} leadingIcon={<span aria-hidden="true">+</span>}>
            حساب جدید
          </Button>
        ) : null}
      </PageHeader>

      <Card>
        <nav className="seg-tabs" role="tablist" aria-label="وضعیت حساب‌ها">
          {(
            [
              ["active", "فعال‌ها"],
              ["inactive", "غیرفعال‌ها"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => {
                setTab(key);
                setPage(1);
              }}
            >
              {label}
            </button>
          ))}
        </nav>

        <form className="toolbar" onSubmit={onSearch} role="search">
          <div className="field toolbar-field">
            <label className="field-label" htmlFor="account-q">
              جستجو
            </label>
            <input
              id="account-q"
              className="input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="نام، شماره تماس یا کد مشتری"
            />
          </div>
          <div className="field toolbar-field">
            <label className="field-label" htmlFor="account-kind-filter">
              نوع حساب
            </label>
            <select
              id="account-kind-filter"
              className="select"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه انواع</option>
              {(types.data?.items ?? []).map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="ghost" isLoading={query.isFetching}>
            جستجو
          </Button>
        </form>
      </Card>

      {query.isLoading ? (
        <LoadingState label="در حال بارگذاری حساب‌ها…" />
      ) : query.isError ? (
        <ErrorState
          title="بارگذاری ناموفق"
          message={query.error?.message ?? "خطا در دریافت حساب‌ها."}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.data && query.data.items.length === 0 ? (
        <EmptyState
          title={tab === "active" ? "حسابی وجود ندارد" : "حساب غیرفعالی وجود ندارد"}
          description={
            q.length > 0 || kind.length > 0
              ? "نتیجه‌ای برای فیلترهای شما پیدا نشد. عبارت دیگری را امتحان کنید."
              : tab === "active"
                ? "هنوز حساب مشتری ثبت نشده است."
                : "همه حساب‌ها فعال هستند."
          }
          action={
            canCreate && tab === "active" ? (
              <Button onClick={openCreate}>ایجاد اولین حساب</Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <DataTable
            caption="فهرست حساب‌های مشتری"
            rowKey={(row) => row.id}
            rows={query.data?.items ?? []}
            columns={[
              {
                key: "id",
                header: "شناسه",
                render: (row) => <span dir="ltr">{row.invoiceNumber ?? row.id}</span>,
              },
              {
                key: "name",
                header: "نام",
                render: (row) => (
                  <>
                    <strong>{row.name || "— بدون نام —"}</strong>
                    <small>{row.kindLabel}</small>
                  </>
                ),
              },
              {
                key: "city",
                header: "شهر",
                render: (row) => row.city || <span className="text-muted">—</span>,
              },
              {
                key: "phones",
                header: "تلفن‌ها",
                render: (row) =>
                  row.phones.length === 0 ? (
                    <span className="text-muted">—</span>
                  ) : (
                    <div className="stack gap-1">
                      {row.phones.map((p) => (
                        <span key={p.id} dir="ltr">
                          {phoneKindLabel(p.kind) ? `${phoneKindLabel(p.kind)}: ` : ""}
                          {formatPhoneFa(p.number)}
                        </span>
                      ))}
                    </div>
                  ),
              },
              {
                key: "contactCount",
                header: "مخاطبین",
                render: (row) => toFaDigits(row.contactCount),
              },
              {
                key: "orderCount",
                header: "سفارش‌ها",
                render: (row) => toFaDigits(row.orderCount),
              },
              ...(canSeeMoney
                ? [
                    {
                      key: "purchaseTotal" as const,
                      header: "مجموع خرید",
                      render: (row: AccountListItem) =>
                        "purchaseTotal" in row ? (
                          <span dir="ltr">{formatToman(row.purchaseTotal)} تومان</span>
                        ) : null,
                    },
                    {
                      key: "balance" as const,
                      header: "مانده بدهی",
                      render: (row: AccountListItem) =>
                        "balance" in row && row.balance ? (
                          <b className="text-warning" dir="ltr">
                            {formatToman(row.balance)} تومان
                          </b>
                        ) : (
                          <span className="text-muted">—</span>
                        ),
                    },
                  ]
                : []),
              {
                key: "active",
                header: "وضعیت",
                render: (row) =>
                  row.active ? (
                    <span className="tag-chip" data-tone="success">فعال</span>
                  ) : (
                    <span className="tag-chip" data-tone="danger">غیرفعال</span>
                  ),
              },
              {
                key: "actions",
                header: "عملیات",
                render: (row) => (
                  <div className="flex gap-2">
                    {canEdit ? (
                      <Button size="sm" variant="ghost" onClick={() => openEdit(row)}>
                        ویرایش
                      </Button>
                    ) : null}
                    {canEdit && row.active ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeactivate(row)}
                        isLoading={deactivate.isPending}
                      >
                        غیرفعال‌سازی
                      </Button>
                    ) : null}
                    {canEdit && !row.active ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleActivate(row)}
                        isLoading={update.isPending}
                      >
                        فعال‌سازی
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />

          <div className="toolbar" aria-label="صفحه‌بندی">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || query.isFetching}
            >
              صفحه قبل
            </Button>
            <span className="text-muted">
              صفحه {toFaDigits(page)} از {toFaDigits(totalPages)} —{" "}
              {toFaDigits(query.data?.total ?? 0)} حساب
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || query.isFetching}
            >
              صفحه بعد
            </Button>
          </div>
        </>
      )}

      {dialogOpen ? (
        editing === null ? (
          <AccountForm
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            account={null}
            onCreated={() => setDialogOpen(false)}
          />
        ) : (
          <AccountDetailDialog id={editing.id} onClose={() => setDialogOpen(false)} />
        )
      ) : null}
    </>
  );
}

/**
 * دیالوگ ویرایش — ابتدا جزئیات کامل حساب (با مخاطبین) از سرور خوانده
 * می‌شود، گزینه‌ای که آیتم لیست در دسترس ندارد. حالت بارگذاری داخل
 * دیالوگ نشان داده می‌شود (CD-09).
 */
function AccountDetailDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useAccountQuery(id);
  if (detail.isLoading) {
    return (
      <Dialog open={true} onClose={onClose} size="lg" title="ویرایش حساب">
        <LoadingState label="در حال بارگذاری جزئیات حساب…" />
      </Dialog>
    );
  }
  if (detail.isError) {
    return (
      <Dialog open={true} onClose={onClose} size="lg" title="ویرایش حساب">
        <ErrorState
          title="بارگذاری ناموفق"
          message={detail.error?.message ?? "خطا در دریافت جزئیات حساب."}
          onRetry={() => void detail.refetch()}
          retrying={detail.isFetching}
        />
      </Dialog>
    );
  }
  return detail.data ? <AccountForm open={true} onClose={onClose} account={detail.data} /> : null;
}
