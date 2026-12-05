/**
 * OrderFormDialog — ایجاد/ویرایش پیش‌فاکتور (PHASE_04 §۳.۱/§۱۰ + فاز ۱۰).
 *
 * تغییرات فاز ۱۰:
 *  - فرم تب‌بندی‌شده: مشتری / اقلام / تخفیف و هزینه / پرداخت / بازبینی.
 *  - جستجوی مشتری + ایجاد مشتری جدید داخل فرم (AccountForm تودرتو).
 *  - تعداد اعشاری بر اساس واحد محصول (م²/متر: ۱٫۵).
 *  - قیمت از کاتالوگ محصول خوانده می‌شود و دستی قابل تغییر نیست.
 *  - برنامه پرداخت (پیش‌تنظیم یا دلخواه) با پیش‌نمایش سروری.
 *  - «ذخیره پیش‌نویس» و «ثبت و ارسال برای تأیید» در یک مرحله.
 */
"use client";

import { useMemo, useState } from "react";
import { Button, Dialog, Input, MoneyInput } from "@components/ui";
import {
  formatToman,
  formatTomanInput,
  parseTomanInputToRial,
  toFaDigits,
  toEnDigits,
} from "@core/formatting";
import { useCatalogProductsQuery } from "@modules/inventory/hooks/useCatalog";
import { faErrorMap } from "@core/validation";
import { PLAN_FIRST, PLAN_GAPS, PAYMENT_PRESETS, PAYMENT_KIND_LABELS } from "../constants";
import {
  createOrderSchema,
  updateOrderSchema,
  type CreateOrderInput,
  type UpdateOrderInput,
} from "../schemas/order.schema";
import { useCreateOrderMutation, useUpdateOrderMutation } from "../hooks/useOrderMutations";
import { useOrderPreviewQuery, type OrderPreviewParams } from "../hooks/useOrders";
import { useAccountsQuery } from "@modules/customers/hooks/useAccounts";
import { AccountForm } from "@modules/customers/components/AccountForm";
import type { OrderDetail, OrderDetailNoMoney } from "../types/order.types";

export type OrderFormDialogProps = {
  open: boolean;
  onClose: () => void;
  /** سفارش موجود برای ویرایش؛ null برای ایجاد. */
  order?: OrderDetail | OrderDetailNoMoney | null;
  /** تبدیل سرنخ به پیش‌فاکتور — شناسه سرنخ در payload قرار می‌گیرد. */
  leadId?: string | null;
  /** حساب پیش‌فرض (مثلاً از صفحه مشتری). */
  accountId?: string | null;
  canRecordCosts?: boolean;
};

type ItemForm = {
  key: string;
  id: string;
  productId: string;
  qty: string;
  price: string;
  discount: string;
  color: string;
  unitCost: string;
};

type FormState = {
  accountId: string;
  line: "prod" | "agency";
  discPct: string;
  discAmt: string;
  ship: string;
  install: string;
  validDays: string;
  note: string;
  preset: string;
  paymentBank: string;
  paymentAccount: string;
  noVat: boolean;
  directExpenses: string;
};

type BuilderForm = {
  pre: string;
  rest: "cash" | "cheque" | "credit";
  n: string;
  gap: "15d" | "1m" | "2m" | "3m";
  first: "1m" | "2m" | "3m";
};

const EMPTY_ITEM: ItemForm = {
  key: "first",
  id: "",
  productId: "",
  qty: "",
  price: "",
  discount: "0",
  color: "",
  unitCost: "",
};

const EMPTY_FORM: FormState = {
  accountId: "",
  line: "prod",
  discPct: "0",
  discAmt: "0",
  ship: "0",
  install: "0",
  validDays: "3",
  note: "",
  preset: "",
  paymentBank: "",
  paymentAccount: "",
  noVat: false,
  directExpenses: "",
};

const DEFAULT_BUILDER: BuilderForm = {
  pre: "30",
  rest: "cheque",
  n: "3",
  gap: "1m",
  first: "1m",
};

const TABS = ["مشتری", "اقلام", "تخفیف و هزینه", "پرداخت", "بازبینی"] as const;

/** مقدار عددی فیلد متن — رشته خالی/نامعتبر به NaN (خطای اعتبارسنجی). */
function num(v: string): number {
  return v.trim().length === 0 ? Number.NaN : Number(toEnDigits(v).replace(/[,٬]/g, ""));
}

/** ویرایش: اقلام سفارش موجود به فرم تبدیل می‌شوند. */
function itemsFromOrder(order: OrderDetail | OrderDetailNoMoney): ItemForm[] {
  return order.items.map((it) => ({
    key: it.id,
    id: it.id,
    productId: it.productId,
    qty: String(it.qty),
    price: "price" in it ? String(it.price) : "",
    discount: "discount" in it ? String(it.discount) : "0",
    color: it.color,
    unitCost: "unitCost" in it && typeof it.unitCost === "number" ? formatTomanInput(it.unitCost) : "",
  }));
}

/**
 * فرم ایجاد/ویرایش پیش‌فاکتور. ویرایش فقط تا مرحله ۵ مجاز است؛
 * سرور این قانون را اجرا می‌کند (این فرم فقط رابط کاربری است).
 */
export function OrderFormDialog({
  open,
  onClose,
  order = null,
  leadId = null,
  accountId = null,
  canRecordCosts = false,
}: OrderFormDialogProps) {
  const editing = order !== null;
  const [tab, setTab] = useState(0);
  const [items, setItems] = useState<ItemForm[]>(
    order ? itemsFromOrder(order) : [{ ...EMPTY_ITEM }],
  );
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    accountId: order?.accountId ?? accountId ?? "",
    line: order?.line ?? "prod",
    discPct: order && "discPct" in order ? String(order.discPct) : "0",
    discAmt: order && "discAmt" in order ? formatTomanInput(order.discAmt) : "0",
    ship: order && "ship" in order ? formatTomanInput(order.ship) : "0",
    install: order && "install" in order ? formatTomanInput(order.install) : "0",
    validDays: String(order?.validDays ?? 3),
    note: order?.note ?? "",
    preset: order?.preset ?? "",
    paymentBank: order?.paymentBank ?? "",
    paymentAccount: order?.paymentAccount ?? "",
    noVat: order?.noVat ?? false,
    directExpenses: order && "directExpenses" in order && typeof order.directExpenses === "number" ? formatTomanInput(order.directExpenses) : "",
  }));
  const [builder, setBuilder] = useState<BuilderForm>(() =>
    order?.planBuilder
      ? {
          pre: String(order.planBuilder.pre),
          rest: order.planBuilder.rest,
          n: String(order.planBuilder.n),
          gap: order.planBuilder.gap,
          first: order.planBuilder.first,
        }
      : DEFAULT_BUILDER,
  );
  const [customPlan, setCustomPlan] = useState(
    () => order !== null && order.preset === "" && order.planBuilder !== null,
  );
  const [search, setSearch] = useState("");
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const createOrder = useCreateOrderMutation();
  const updateOrder = useUpdateOrderMutation();
  const accounts = useAccountsQuery({ page: 1, pageSize: 200, q: "", includeInactive: false, active: true });
  const catalog = useCatalogProductsQuery();
  const pending = createOrder.isPending || updateOrder.isPending;

  const productOf = (id: string) => catalog.data?.items.find((p) => p.id === id);

  const accountOptions = useMemo(() => {
    const list = accounts.data?.items ?? [];
    const q = search.trim();
    if (q.length === 0) return list;
    const needle = q.toLowerCase();
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(needle) ||
        a.id.toLowerCase().includes(needle) ||
        a.phones.some((p) => p.number.includes(toEnDigits(q))),
    );
  }, [accounts.data, search]);

  const setItem = (index: number, patch: Partial<ItemForm>): void => {
    setItems((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addItem = (): void => {
    setItems((rows) => [...rows, { ...EMPTY_ITEM, key: crypto.randomUUID() }]);
  };

  const removeItem = (index: number): void => {
    setItems((rows) => (rows.length > 1 ? rows.filter((_, i) => i !== index) : rows));
  };

  const buildItems = () =>
    items.map((it) => ({
      ...(it.id.length > 0 ? { id: it.id } : {}),
      productId: it.productId.trim(),
      qty: num(it.qty),
      price: num(it.price),
      discount: it.discount.trim().length === 0 ? 0 : num(it.discount),
      color: it.color.trim(),
      ...(canRecordCosts ? { unitCost: it.unitCost ? parseTomanInputToRial(it.unitCost) : null } : {}),
    }));

  const planBuilder = useMemo(() => {
    if (!customPlan) return undefined;
    return {
      pre: num(builder.pre) || 0,
      preMode: "pct" as const,
      preAmt: 0,
      rest: builder.rest,
      n: Math.max(1, Math.min(12, Math.round(num(builder.n) || 1))),
      gap: builder.gap,
      first: builder.first,
    };
  }, [customPlan, builder]);

  const previewParams: OrderPreviewParams | null = useMemo(() => {
    if (tab !== 3) return null;
    const built = buildItems();
    const valid = built.length > 0 && built.every((it) => it.productId.length > 0 && it.qty > 0 && it.price > 0);
    if (!valid) return null;
    return {
      line: form.line,
      items: built as OrderPreviewParams["items"],
      discPct: num(form.discPct) || 0,
      discAmt: parseTomanInputToRial(form.discAmt) || 0,
      ship: parseTomanInputToRial(form.ship) || 0,
      install: parseTomanInputToRial(form.install) || 0,
      noVat: form.noVat,
      validDays: Math.max(1, Math.round(num(form.validDays) || 3)),
      preset: customPlan ? "" : form.preset,
      ...(planBuilder ? { planBuilder } : {}),
    };
    // buildItems از items/form مشتق است؛ وابستگی‌های مستقیم کافی‌اند.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, items, form, customPlan, planBuilder, canRecordCosts]);

  const preview = useOrderPreviewQuery(previewParams);

  /** خطای هر فیلد را به تب مربوطه نگاشت می‌کند (UX). */
  const tabOfError = (key: string): number => {
    if (key.startsWith("items")) return 1;
    if (["discPct", "discAmt", "ship", "install", "validDays", "noVat", "note", "directExpenses"].includes(key)) return 2;
    if (key.startsWith("plan") || key === "preset") return 3;
    return 0;
  };

  const handleSave = (submit: boolean): void => {
    setFieldErrors({});
    if (submit && form.accountId.length === 0) {
      setFieldErrors({ accountId: "برای ارسال پیش‌فاکتور، مشتری را انتخاب کنید." });
      setTab(0);
      return;
    }

    if (editing && order !== null) {
      const payload: UpdateOrderInput = {
        accountId: form.accountId.length > 0 ? form.accountId : null,
        line: form.line,
        items: buildItems() as UpdateOrderInput["items"],
        ...(canRecordCosts ? { directExpenses: form.directExpenses ? parseTomanInputToRial(form.directExpenses) : null } : {}),
        discPct: num(form.discPct),
        discAmt: parseTomanInputToRial(form.discAmt),
        ship: parseTomanInputToRial(form.ship),
        install: parseTomanInputToRial(form.install),
        noVat: form.noVat,
        validDays: num(form.validDays),
        note: form.note.trim(),
        preset: customPlan ? "" : form.preset,
        ...(planBuilder ? { planBuilder } : {}),
        paymentBank: form.paymentBank.trim(),
        paymentAccount: form.paymentAccount.trim(),
      };
      const parsed = updateOrderSchema.safeParse(payload, { error: faErrorMap as never });
      if (!parsed.success) {
        const errors = collectErrors(parsed.error.issues);
        setFieldErrors(errors);
        setTab(tabOfError(Object.keys(errors)[0] ?? ""));
        return;
      }
      updateOrder.mutate({ id: order.id, data: parsed.data }, { onSuccess: () => onClose() });
      return;
    }

    const payload: CreateOrderInput = {
      ...(form.accountId.length > 0 ? { accountId: form.accountId } : {}),
      ...(leadId && leadId.length > 0 ? { leadId } : {}),
      line: form.line,
      items: buildItems() as CreateOrderInput["items"],
      ...(canRecordCosts ? { directExpenses: form.directExpenses ? parseTomanInputToRial(form.directExpenses) : null } : {}),
      discPct: num(form.discPct),
      discAmt: parseTomanInputToRial(form.discAmt),
      ship: parseTomanInputToRial(form.ship),
      install: parseTomanInputToRial(form.install),
      noVat: form.noVat,
      validDays: num(form.validDays),
      note: form.note.trim(),
      preset: customPlan ? "" : form.preset,
      ...(planBuilder ? { planBuilder } : {}),
      paymentBank: form.paymentBank.trim(),
      paymentAccount: form.paymentAccount.trim(),
      submit,
    };
    const parsed = createOrderSchema.safeParse(payload, { error: faErrorMap as never });
    if (!parsed.success) {
      const errors = collectErrors(parsed.error.issues);
      setFieldErrors(errors);
      setTab(tabOfError(Object.keys(errors)[0] ?? ""));
      return;
    }
    createOrder.mutate(parsed.data, { onSuccess: () => onClose() });
  };

  const serverError = createOrder.error?.message ?? updateOrder.error?.message ?? null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size={editing ? "lg" : "full"}
      title={editing ? `ویرایش پیش‌فاکتور ${order?.id}` : "پیش‌فاکتور جدید"}
      description={
        editing
          ? "ویرایش فقط در مراحل ۱ تا ۵ مجاز است (سرور بررسی می‌کند)."
          : "بخش‌ها را به ترتیب پر کنید؛ در پایان پیش‌نویس را ذخیره یا برای تأیید ارسال کنید."
      }
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setTab((t) => Math.max(0, t - 1))} disabled={tab === 0 || pending}>
            مرحله قبل
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setTab((t) => Math.min(TABS.length - 1, t + 1))} disabled={tab === TABS.length - 1 || pending}>
            مرحله بعد
          </Button>
          <span className="grow" />
          <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
            انصراف
          </Button>
          <Button type="button" variant="ghost" isLoading={pending} onClick={() => handleSave(false)}>
            {editing ? "ذخیره تغییرات" : "ذخیره پیش‌نویس"}
          </Button>
          {!editing ? (
            <Button type="button" isLoading={pending} onClick={() => handleSave(true)}>
              ثبت و ارسال برای تأیید
            </Button>
          ) : null}
        </div>
      }
    >
      <form
        id="order-form"
        className="stack gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          handleSave(false);
        }}
        noValidate
      >
        {serverError ? (
          <p className="field-error" role="alert">
            {serverError}
          </p>
        ) : null}

        <nav className="seg-tabs" role="tablist" aria-label="بخش‌های پیش‌فاکتور">
          {TABS.map((label, i) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={tab === i}
              onClick={() => setTab(i)}
              className={tab === i ? "active" : undefined}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* ۱) مشتری */}
        <section role="tabpanel" aria-label="مشتری" hidden={tab !== 0} className="stack gap-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label className="field-label" htmlFor="order-search">
                جستجوی مشتری
              </label>
              <input
                id="order-search"
                className="input"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="نام، شناسه یا شماره تلفن"
                disabled={pending}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="order-account">
                مشتری (حساب)
              </label>
              <select
                id="order-account"
                className="select"
                value={form.accountId}
                onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value }))}
                disabled={pending}
              >
                <option value="">— بدون مشتری (بعداً) —</option>
                {accountOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name.length > 0 ? a.name : a.id}
                  </option>
                ))}
              </select>
              {fieldErrors.accountId ? (
                <p className="field-error" role="alert">
                  {fieldErrors.accountId}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="ghost" size="sm" onClick={() => setNewCustomerOpen(true)} disabled={pending}>
              + مشتری جدید
            </Button>
            <div className="field">
              <label className="field-label" htmlFor="order-line">
                خط محصول
              </label>
              <select
                id="order-line"
                className="select"
                value={form.line}
                onChange={(e) => setForm((f) => ({ ...f, line: e.target.value as "prod" | "agency" }))}
                disabled={pending}
              >
                <option value="prod">تولیدی</option>
                <option value="agency">نمایندگی</option>
              </select>
            </div>
          </div>
          <p className="field-hint">مشتری در زمان «ارسال برای تأیید» اجباری می‌شود.</p>
        </section>

        {/* ۲) اقلام */}
        <section role="tabpanel" aria-label="اقلام" hidden={tab !== 1} className="stack gap-2">
          {items.map((it, i) => {
            const product = productOf(it.productId);
            const qty = num(it.qty);
            const price = num(it.price);
            const discount = num(it.discount);
            const lineTotal =
              Number.isFinite(qty) && Number.isFinite(price)
                ? Math.round(qty * price * (100 - (Number.isFinite(discount) ? discount : 0)) / 100)
                : 0;
            return (
              <div key={it.key} className="grid grid-cols-2 gap-2 sm:grid-cols-7 items-end" data-order-item>
                <div className="field col-span-2">
                  <label className="field-label" htmlFor={`item-product-${i}`}>
                    محصول
                  </label>
                  <select
                    id={`item-product-${i}`}
                    className="select"
                    value={it.productId}
                    onChange={(e) => {
                      const product = productOf(e.target.value);
                      setItem(i, {
                        productId: e.target.value,
                        price: product ? String(product.price ?? "") : "",
                        color: "",
                      });
                    }}
                    disabled={pending}
                    required
                  >
                    <option value="">انتخاب محصول</option>
                    {catalog.data?.items
                      .filter((p) => p.line === form.line)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.code}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`item-qty-${i}`}>
                    تعداد
                  </label>
                  <span className="os-qty">
                    <input
                      id={`item-qty-${i}`}
                      className="input"
                      type="text"
                      inputMode="decimal"
                      value={it.qty}
                      onChange={(e) => setItem(i, { qty: e.target.value })}
                      disabled={pending}
                      dir="ltr"
                      required
                    />
                    <small>{product?.unit ?? ""}</small>
                  </span>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`item-price-${i}`}>
                    قیمت (تومان)
                  </label>
                  <MoneyInput
                    id={`item-price-${i}`}
                    value={formatTomanInput(it.price)}
                    onChange={() => {
                      /* قیمت فقط از کاتالوگ می‌آید — قابل ویرایش نیست */
                    }}
                    aria-label="قیمت از کاتالوگ"
                    readOnly
                    disabled={pending}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`item-discount-${i}`}>
                    تخفیف قلم (٪)
                  </label>
                  <input
                    id={`item-discount-${i}`}
                    className="input"
                    type="text"
                    inputMode="decimal"
                    value={it.discount}
                    onChange={(e) => setItem(i, { discount: e.target.value })}
                    disabled={pending}
                    dir="ltr"
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`item-color-${i}`}>
                    رنگ
                  </label>
                  <select
                    id={`item-color-${i}`}
                    className="select"
                    value={it.color}
                    onChange={(e) => setItem(i, { color: e.target.value })}
                    disabled={pending}
                  >
                    <option value="">—</option>
                    {(Array.isArray(product?.colors) ? (product!.colors as string[]) : []).map((color) => (
                      <option key={color} value={color}>
                        {color}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2 items-end">
                  <span className="text-muted" dir="ltr">
                    {formatToman(lineTotal)} تومان
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => removeItem(i)}
                    disabled={pending || items.length <= 1}
                    aria-label={`حذف قلم ${toFaDigits(i + 1)}`}
                  >
                    حذف
                  </Button>
                </div>
                {canRecordCosts ? <MoneyInput label={"بهای واحد · ردیف " + toFaDigits(i + 1)} name={"cost-" + i}
                  value={it.unitCost} onChange={(value) => setItem(i, { unitCost: value })} /> : null}
              </div>
            );
          })}
          {itemsFieldError(fieldErrors) ? (
            <p className="field-error" role="alert">
              {itemsFieldError(fieldErrors)}
            </p>
          ) : null}
          <Button type="button" variant="ghost" size="sm" onClick={addItem} disabled={pending}>
            + افزودن قلم
          </Button>
          <p className="field-hint">
            قیمت هر قلم از کاتالوگ محصول خوانده می‌شود و دستی تغییر نمی‌کند. تعداد می‌تواند
            اعشاری باشد (مثلاً ۱٫۵ مترمربع).
          </p>
        </section>

        {/* ۳) تخفیف و هزینه */}
        <section role="tabpanel" aria-label="تخفیف و هزینه" hidden={tab !== 2} className="stack gap-3">
          {canRecordCosts ? <MoneyInput label="هزینهٔ مستقیم فاکتور (تومان، اختیاری)" name="directExpenses"
            value={form.directExpenses} onChange={(value) => setForm((draft) => ({ ...draft, directExpenses: value }))} /> : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              id="order-discpct"
              name="discPct"
              label="تخفیف کل (٪)"
              type="text"
              inputMode="decimal"
              value={form.discPct}
              onChange={(e) => setForm((f) => ({ ...f, discPct: e.target.value }))}
              error={fieldErrors.discPct}
              disabled={pending}
              dir="ltr"
            />
            <MoneyInput
              id="order-discamt"
              name="discAmt"
              label="مبلغ تخفیف (تومان)"
              value={form.discAmt}
              onChange={(discAmt) => setForm((f) => ({ ...f, discAmt }))}
              error={fieldErrors.discAmt}
              disabled={pending}
            />
            <Input
              id="order-validdays"
              name="validDays"
              label="اعتبار پیش‌فاکتور (روز)"
              type="text"
              inputMode="decimal"
              value={form.validDays}
              onChange={(e) => setForm((f) => ({ ...f, validDays: e.target.value }))}
              error={fieldErrors.validDays}
              disabled={pending}
              dir="ltr"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <MoneyInput
              id="order-ship"
              name="ship"
              label="هزینه حمل (تومان)"
              value={form.ship}
              onChange={(ship) => setForm((f) => ({ ...f, ship }))}
              error={fieldErrors.ship}
              disabled={pending}
            />
            <MoneyInput
              id="order-install"
              name="install"
              label="هزینه نصب (تومان)"
              value={form.install}
              onChange={(install) => setForm((f) => ({ ...f, install }))}
              error={fieldErrors.install}
              disabled={pending}
            />
            <div className="field">
              <label className="field-label" htmlFor="order-novat">
                مالیات بر ارزش افزوده
              </label>
              <select
                id="order-novat"
                className="select"
                value={form.noVat ? "1" : "0"}
                onChange={(e) => setForm((f) => ({ ...f, noVat: e.target.value === "1" }))}
                disabled={pending}
              >
                <option value="0">محاسبه شود</option>
                <option value="1">بدون مالیات</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="order-note">
              یادداشت برای مشتری
            </label>
            <textarea
              id="order-note"
              className="textarea"
              rows={3}
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              disabled={pending}
            />
          </div>
        </section>

        {/* ۴) پرداخت */}
        <section role="tabpanel" aria-label="پرداخت" hidden={tab !== 3} className="stack gap-3">
          <div className="pf-presets">
            {PAYMENT_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                className="pf-pc"
                aria-pressed={!customPlan && form.preset === p.key}
                onClick={() => {
                  setCustomPlan(false);
                  setForm((f) => ({ ...f, preset: p.key }));
                }}
                disabled={pending}
              >
                <b>{p.label}</b>
              </button>
            ))}
            <button
              type="button"
              className="pf-pc"
              aria-pressed={customPlan}
              onClick={() => {
                setCustomPlan(true);
                setForm((f) => ({ ...f, preset: "" }));
              }}
              disabled={pending}
            >
              <b>برنامه دلخواه</b>
            </button>
          </div>

          {customPlan ? (
            <div className="grid gap-3 sm:grid-cols-4">
              <Input
                id="plan-pre"
                label="پیش‌پرداخت (٪)"
                dir="ltr"
                value={builder.pre}
                onChange={(e) => setBuilder((b) => ({ ...b, pre: e.target.value }))}
                disabled={pending}
              />
              <div className="field">
                <label className="field-label" htmlFor="plan-rest">
                  باقی‌مانده
                </label>
                <select
                  id="plan-rest"
                  className="select"
                  value={builder.rest}
                  onChange={(e) => setBuilder((b) => ({ ...b, rest: e.target.value as BuilderForm["rest"] }))}
                  disabled={pending}
                >
                  <option value="cheque">با چک</option>
                  <option value="cash">واریز بعدی</option>
                  <option value="credit">نسیه (تحویل)</option>
                </select>
              </div>
              <Input
                id="plan-n"
                label="تعداد چک"
                dir="ltr"
                value={builder.n}
                onChange={(e) => setBuilder((b) => ({ ...b, n: e.target.value }))}
                disabled={pending}
              />
              <div className="field">
                <label className="field-label" htmlFor="plan-gap">
                  فاصله چک‌ها
                </label>
                <select
                  id="plan-gap"
                  className="select"
                  value={builder.gap}
                  onChange={(e) => setBuilder((b) => ({ ...b, gap: e.target.value as BuilderForm["gap"] }))}
                  disabled={pending}
                >
                  {PLAN_GAPS.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="plan-first">
                  اولین چک
                </label>
                <select
                  id="plan-first"
                  className="select"
                  value={builder.first}
                  onChange={(e) => setBuilder((b) => ({ ...b, first: e.target.value as BuilderForm["first"] }))}
                  disabled={pending}
                >
                  {PLAN_FIRST.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="order-payment-bank"
              name="paymentBank"
              label="بانک/صندوق دریافت وجه"
              value={form.paymentBank}
              onChange={(event) => setForm((state) => ({ ...state, paymentBank: event.target.value }))}
              error={fieldErrors.paymentBank}
              disabled={pending}
            />
            <Input
              id="order-payment-account"
              name="paymentAccount"
              label="شماره حساب، کارت یا شبا"
              value={form.paymentAccount}
              onChange={(event) => setForm((state) => ({ ...state, paymentAccount: event.target.value }))}
              error={fieldErrors.paymentAccount}
              disabled={pending}
              dir="ltr"
            />
          </div>

          <div className="card" aria-label="پیش‌نمایش برنامه پرداخت">
            {preview.isLoading ? (
              <p className="hint">در حال محاسبه…</p>
            ) : preview.data && preview.data.plan.rows.length > 0 ? (
              <>
                <p className="hint" dir="ltr">
                  مبلغ نهایی: {formatToman(preview.data.calc.total)} تومان — جمع برنامه:{" "}
                  {formatToman(preview.data.plan.sum)} تومان
                </p>
                <ul className="stack gap-1">
                  {preview.data.plan.rows.map((r, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="pf-k">{toFaDigits(i + 1)}</span>
                      <b>{PAYMENT_KIND_LABELS[r.kind] ?? r.kind}</b>
                      <span dir="ltr">{formatToman(r.amount)} تومان</span>
                      <span className="field-hint">{r.due ?? "—"}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="hint">
                پس از تکمیل اقلام، یک پیش‌تنظیم یا برنامه دلخواه انتخاب کنید تا برنامه پرداخت نمایش
                داده شود. برنامه اختیاری است و در مرحله مالی هم قابل تنظیم است.
              </p>
            )}
            {preview.isError ? <p className="field-error">{preview.error?.message}</p> : null}
          </div>
        </section>

        {/* ۵) بازبینی */}
        <section role="tabpanel" aria-label="بازبینی" hidden={tab !== 4} className="stack gap-3">
          <dl className="bom-totals">
            <div>
              <dt>مشتری</dt>
              <dd>
                {accounts.data?.items.find((a) => a.id === form.accountId)?.name ?? "— انتخاب نشده —"}
              </dd>
            </div>
            <div>
              <dt>تعداد اقلام</dt>
              <dd>{toFaDigits(items.filter((i) => i.productId).length)}</dd>
            </div>
            <div>
              <dt>مبلغ نهایی (سرور)</dt>
              <dd>{preview.data ? `${formatToman(preview.data.calc.total)} تومان` : "—"}</dd>
            </div>
            <div>
              <dt>برنامه پرداخت</dt>
              <dd>
                {preview.data && preview.data.plan.rows.length > 0
                  ? `${toFaDigits(preview.data.plan.rows.length)} ردیف`
                  : "بدون برنامه"}
              </dd>
            </div>
          </dl>
          <p className="field-hint">
            برای دیدن مبلغ نهایی و برنامه، تب «پرداخت» را باز کنید. «ثبت و ارسال برای تأیید»
            پیش‌فاکتور را در همان مرحله به صف تأیید می‌فرستد.
          </p>
        </section>
      </form>

      {newCustomerOpen ? (
        <AccountForm
          open={newCustomerOpen}
          onClose={() => setNewCustomerOpen(false)}
          account={null}
          onCreated={(created) => {
            setForm((f) => ({ ...f, accountId: created.id }));
            setNewCustomerOpen(false);
          }}
        />
      ) : null}
    </Dialog>
  );
}

/** اولین پیام خطای آرایه اقلام یا یکی از اقلام آن (مثلاً items.0.price). */
function itemsFieldError(errors: Record<string, string>): string | null {
  if (errors["items"]) return errors["items"];
  for (const [key, msg] of Object.entries(errors)) {
    if (key.startsWith("items.")) return msg;
  }
  return null;
}

/** جمع‌آوری اولین پیام هر مسیر (مثل zodErrorToFields — R-13). */
function collectErrors(issues: { path: (string | number | symbol)[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    if (!fields[key]) fields[key] = issue.message || "مقدار نامعتبر است.";
  }
  return fields;
}
