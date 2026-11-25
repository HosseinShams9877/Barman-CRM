/**
 * BuyFormDialog — فرم ثبت/ویرایش درخواست خرید (PHASE_06 §۶/§۷ + فاز ۹).
 *
 * ویرایش فقط در وضعیت `req` مجاز است (در سرویس بررسی می‌شود — ۴۰۰).
 * نوع خرید (app/buy.js:13/91):
 *   raw    → اقلام از کاتالوگ مواد خام؛ ورود به انبار مواد.
 *   agency → اقلام از محصولات نمایندگی؛ ورود به انبار دپو.
 * قیمت پیش‌فرض کالای نمایندگی ۷۵٪ قیمت فروش است (app/buy.js:281 —
 * Math.round(p.price * 0.75)). قیمت فقط برای نقش‌های دارای money.view
 * قابل ورود است (R-32 — فیلتر سمت سرور، پنهان‌سازی ورودی فقط UX).
 * حداقل یک قلم لازم است (app/buy.js:۱۳۸).
 */
"use client";

import { useState } from "react";
import { Button, Dialog, MoneyInput } from "@components/ui";
import { ErrorState } from "@components/feedback";
import { useMeQuery } from "@modules/auth/hooks/useAuth";
import { useCatalogMaterialsQuery, useCatalogProductsQuery } from "@modules/inventory/hooks/useCatalog";
import { formatToman, formatTomanInput, parseTomanInputToRial, toFaDigits } from "@core/formatting";
import { useSuppliersQuery } from "../hooks/useSuppliers";
import { useCreateBuyMutation, useUpdateBuyMutation } from "../hooks/useBuyMutations";
import { BUY_KIND_LABELS, type BuyKind } from "../constants";
import type { BuyDetail, BuyDetailNoMoney } from "../types/buy.types";
import type { CreateBuyInput } from "../schemas/buy.schema";

/** شکل محلی یک قلم در حالت ویرایش — materialId یا productId. */
type ItemDraft = {
  key: string;
  itemId: string;
  qty: string;
  price: string;
};

type SideCostDraft = { key: string; title: string; amount: string };

export type BuyFormDialogProps = {
  open: boolean;
  onClose: () => void;
  /** خرید موجود برای ویرایش — فقط در وضعیت `req`؛ `null` برای ثبت جدید. */
  buy?: BuyDetail | BuyDetailNoMoney | null;
};

/** تبدیل اقلام خرید موجود به پیش‌نویس فرم. */
function itemsToDraft(buy: BuyDetail | BuyDetailNoMoney): ItemDraft[] {
  return buy.items.map((it) => ({
    key: it.id,
    itemId: it.materialId ?? it.productId ?? "",
    qty: String(it.qty),
    price: "price" in it ? String(it.price) : "",
  }));
}

let draftSeq = 0;
/** شناسه یکتا برای هر ردیف پیش‌نویس (کلید لیست). */
function nextKey(): string {
  draftSeq += 1;
  return `draft-${draftSeq}`;
}

export function BuyFormDialog({ open, onClose, buy = null }: BuyFormDialogProps) {
  const me = useMeQuery();
  const permissions = new Set(me.data?.permissions ?? []);
  const canSeeMoney = permissions.has("money.view");

  const suppliers = useSuppliersQuery();
  const catalog = useCatalogMaterialsQuery();
  const productsCatalog = useCatalogProductsQuery();
  const createMutation = useCreateBuyMutation();
  const updateMutation = useUpdateBuyMutation();

  const isEdit = buy !== null;

  // والد دیالوگ را فقط هنگام باز بودن mount می‌کند، پس مقداردهی اولیه
  // state از `buy` همان reset در هر بار open است (جای useEffect).
  const [kind, setKind] = useState<BuyKind>(() => (buy?.kind ?? "raw") as BuyKind);
  const [supplierId, setSupplierId] = useState<string>(() => buy?.supplierId ?? "");
  const [note, setNote] = useState<string>(() => buy?.note ?? "");
  const [items, setItems] = useState<ItemDraft[]>(() =>
    isEdit ? itemsToDraft(buy!) : [{ key: nextKey(), itemId: "", qty: "", price: "" }],
  );
  const [sideCosts, setSideCosts] = useState<SideCostDraft[]>(() =>
    buy && "sideCosts" in buy
      ? buy.sideCosts.map((cost) => ({
          key: nextKey(),
          title: cost.title,
          amount: "amount" in cost ? String(cost.amount) : "",
        }))
      : [],
  );
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = isEdit ? updateMutation : createMutation;
  const isSubmitting = mutation.isPending;

  const addRow = (): void => {
    setItems((prev) => [...prev, { key: nextKey(), itemId: "", qty: "", price: "" }]);
  };

  const removeRow = (key: string): void => {
    setItems((prev) => prev.filter((row) => row.key !== key));
  };

  const updateRow = (key: string, patch: Partial<ItemDraft>): void => {
    setItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  /** تغییر نوع خرید — دکمه‌های رادیویی فرم Demo (app/buy.js:95). */
  const changeKind = (next: BuyKind): void => {
    if (next === kind) return;
    setKind(next);
    setSupplierId("");
    setItems([{ key: nextKey(), itemId: "", qty: "", price: "" }]);
  };

  /**
   * قیمت پیش‌فرض هنگام انتخاب قلم (app/buy.js:281):
   * مواد خام price کاتالوگ؛ محصول نمایندگی round(price × 0.75).
   */
  const defaultPriceOf = (itemId: string): string => {
    if (kind === "raw") {
      const m = catalog.data?.items.find((x) => x.id === itemId);
      return m ? String(m.price) : "";
    }
    const p = productsCatalog.data?.items.find((x) => x.id === itemId);
    return p && typeof p.price === "number" ? String(Math.round(p.price * 0.75)) : "";
  };

  /** جمع اقلام — فقط نمایش؛ اعتبارسنجی نهایی در سرویس/Zod. */
  const total = items.reduce((sum, row) => {
    const qty = Number(row.qty);
    const price = Number(row.price);
    if (!Number.isFinite(qty) || !Number.isFinite(price)) return sum;
    return sum + Math.round(qty * price);
  }, 0);
  const sideCostsTotal = sideCosts.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);

  const itemOptions =
    kind === "raw"
      ? (catalog.data?.items ?? []).map((m) => ({ id: m.id, label: `${m.name} (${m.code})` }))
      : (productsCatalog.data?.items ?? [])
          .filter((p) => p.line === "agency")
          .map((p) => ({ id: p.id, label: `${p.name} (${p.code})` }));

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    setFormError(null);

    const payload: CreateBuyInput = {
      kind,
      items: items
        .filter((row) => row.itemId.length > 0)
        .map((row) =>
          kind === "raw"
            ? { materialId: row.itemId, qty: Number(row.qty), price: Number(row.price) }
            : { productId: row.itemId, qty: Number(row.qty), price: Number(row.price) },
        ),
      sideCosts: sideCosts
        .filter((row) => row.title.trim().length > 0 || Number(row.amount) > 0)
        .map((row) => ({ title: row.title.trim(), amount: Number(row.amount) })),
      note: note.trim().length > 0 ? note.trim() : undefined,
    };
    if (supplierId.length > 0) payload.supplierId = supplierId;

    if (isEdit && buy) {
      updateMutation.mutate(
        { id: buy.id, data: { ...payload, rev: buy.rev } },
        {
          onSuccess: () => onClose(),
          onError: (err) => setFormError(err.message),
        },
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: () => onClose(),
        onError: (err) => setFormError(err.message),
      });
    }
  };

  const suppliersOfKind = (suppliers.data ?? []).filter((s) => s.kind === kind);

  return (
    <Dialog
      open={open}
      size="lg"
      title={isEdit ? `ویرایش خرید ${toFaDigits(buy?.id ?? "")}` : "درخواست خرید جدید"}
      description="حداقل یک قلم لازم است. ویرایش فقط قبل از تأیید مدیریت ممکن است."
      onClose={onClose}
    >
      <form className="stack gap-4" onSubmit={handleSubmit}>
        {suppliers.isError ? (
          <ErrorState
            title="بارگذاری تأمین‌کنندگان ناموفق"
            message={suppliers.error?.message ?? "خطا در دریافت فهرست تأمین‌کنندگان."}
          />
        ) : null}

        {/* چه می‌خرید؟ — app/buy.js:95 */}
        <div className="field">
          <span className="field-label" id="buy-kind-label">
            چه می‌خرید؟
          </span>
          <div className="pd-chips" role="radiogroup" aria-labelledby="buy-kind-label">
            {(["raw", "agency"] as const).map((k) => (
              <label key={k} className="ld-radio">
                <input
                  type="radio"
                  name="buy-kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => changeKind(k)}
                />{" "}
                {k === "raw" ? "مواد اولیه (برای کارگاه تولید)" : "کالای نمایندگی (برای انبار دپو)"}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="buy-supplier">
            تأمین‌کننده
          </label>
          <select
            id="buy-supplier"
            className="select"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            disabled={suppliers.isLoading}
          >
            <option value="">— بدون تأمین‌کننده —</option>
            {suppliersOfKind.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="page-head">
            <h2 className="h3">اقلام خرید ({BUY_KIND_LABELS[kind]})</h2>
            <Button type="button" size="sm" variant="ghost" onClick={addRow}>
              افزودن قلم
            </Button>
          </div>

          <div className="stack gap-2">
            {items.map((row) => (
              <div key={row.key} className="flex flex-wrap gap-2 items-end" data-buy-item>
                <div className="field grow-2">
                  <label className="sr-only" htmlFor={`item-${row.key}`}>
                    {kind === "raw" ? "ماده خام" : "محصول نمایندگی"}
                  </label>
                  <select
                    id={`item-${row.key}`}
                    className="select"
                    value={row.itemId}
                    onChange={(e) =>
                      updateRow(row.key, { itemId: e.target.value, price: defaultPriceOf(e.target.value) })
                    }
                    aria-label={kind === "raw" ? "ماده خام" : "محصول نمایندگی"}
                  >
                    <option value="">{kind === "raw" ? "انتخاب ماده…" : "انتخاب محصول…"}</option>
                    {itemOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field grow">
                  <label className="sr-only" htmlFor={`qty-${row.key}`}>
                    مقدار
                  </label>
                  <input
                    id={`qty-${row.key}`}
                    className="input"
                    type="number"
                    min="0"
                    step="0.001"
                    inputMode="decimal"
                    value={row.qty}
                    onChange={(e) => updateRow(row.key, { qty: e.target.value })}
                    aria-label="مقدار"
                    placeholder="مقدار"
                  />
                </div>
                {canSeeMoney ? (
                  <MoneyInput
                    id={`price-${row.key}`}
                    value={formatTomanInput(row.price)}
                    onChange={(formatted) =>
                      updateRow(row.key, { price: String(parseTomanInputToRial(formatted) || 0) })
                    }
                    aria-label={
                      kind === "raw" ? "قیمت خودکار از آخرین خرید" : "قیمت واحد به تومان"
                    }
                    placeholder={kind === "raw" ? "قیمت خودکار" : "قیمت واحد (تومان)"}
                    className="grow"
                  />
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => removeRow(row.key)}
                  aria-label="حذف قلم"
                >
                  حذف
                </Button>
              </div>
            ))}
          </div>
          {items.length === 0 ? (
            <p className="text-muted">حداقل یک قلم اضافه کنید.</p>
          ) : null}
        </div>

        {canSeeMoney ? (
          <div>
            <div className="page-head">
              <h2 className="h3">هزینه‌های جانبی</h2>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSideCosts((rows) => [...rows, { key: nextKey(), title: "", amount: "" }])}
              >
                افزودن هزینه
              </Button>
            </div>
            <div className="stack gap-2">
              {sideCosts.map((cost) => (
                <div key={cost.key} className="flex flex-wrap gap-2 items-end">
                  <input
                    className="input grow-2"
                    value={cost.title}
                    maxLength={96}
                    placeholder="عنوان؛ مانند هزینه باربری"
                    aria-label="عنوان هزینه جانبی"
                    onChange={(event) => setSideCosts((rows) => rows.map((row) => row.key === cost.key ? { ...row, title: event.target.value } : row))}
                  />
                  <MoneyInput
                    value={formatTomanInput(cost.amount)}
                    onChange={(formatted) => setSideCosts((rows) => rows.map((row) => row.key === cost.key ? { ...row, amount: String(parseTomanInputToRial(formatted) || 0) } : row))}
                    placeholder="مبلغ (تومان)"
                    aria-label="مبلغ هزینه جانبی"
                    className="grow"
                  />
                  <Button type="button" size="sm" variant="danger" onClick={() => setSideCosts((rows) => rows.filter((row) => row.key !== cost.key))}>
                    حذف
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="field">
          <label className="field-label" htmlFor="buy-note">
            یادداشت
          </label>
          <textarea
            id="buy-note"
            className="input"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        {canSeeMoney ? (
          <p className="text-muted" dir="ltr">
            جمع اقلام: {formatToman(total)} تومان — هزینه جانبی: {formatToman(sideCostsTotal)} تومان — مبلغ کل: {formatToman(total + sideCostsTotal)} تومان
          </p>
        ) : null}
        {kind === "raw" ? (
          <p className="field-hint">
            قیمت خرید واقعی ماده را وارد کنید. هزینه‌های جانبی به نسبت ارزش اقلام توزیع می‌شوند و قیمت تمام‌شده کاتالوگ مواد را به‌روز می‌کنند.
          </p>
        ) : null}

        {formError ? <p className="field-error" role="alert">{formError}</p> : null}
        {mutation.isError && !formError ? (
          <p className="field-error" role="alert">{mutation.error?.message}</p>
        ) : null}

        <div className="toolbar" aria-label="عملیات فرم">
          <Button type="submit" isLoading={isSubmitting}>
            {isEdit ? "ذخیره تغییرات" : "ثبت درخواست خرید"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
            انصراف
          </Button>
        </div>
        {!isEdit && itemOptions.length === 0 && !catalog.isLoading ? (
          <p className="text-muted">
            {kind === "raw"
              ? "ابتدا در کاتالوگ مواد اولیه ثبت کنید."
              : "محصول نمایندگی‌ای در کاتالوگ وجود ندارد."}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
