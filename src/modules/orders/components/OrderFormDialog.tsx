/**
 * OrderFormDialog — ایجاد/ویرایش پیش‌فاکتور (PHASE_04 §۳.۱/§۱۰ + فاز ۱۰).
 *
 * تغییرات فاز ۱۰:
 *  - فرم تب‌بندی‌شده: مشتری / اقلام / تخفیف و هزینه / پرداخت / بازبینی.
 *  - جستجوی مشتری + ایجاد مشتری جدید داخل فرم (AccountForm تودرتو).
 *  - تعداد اعشاری بر اساس واحد محصول (م²/متر: ۱٫۵).
 *  - فی پیش‌فاکتور با قیمت فهرست مقداردهی می‌شود و در فرم فروش قابل تغییر است.
 *  - برنامه پرداخت (پیش‌تنظیم یا دلخواه) با پیش‌نمایش سروری.
 *  - «ذخیره پیش‌نویس» و «ثبت و ارسال برای تأیید» در یک مرحله.
 */
"use client";

import { useMemo, useState } from "react";
import { useToast } from "@components/feedback";
import { Button, Dialog, Input, MoneyInput } from "@components/ui";
import { Icon } from "@components/ui/Icon";
import {
  formatToman,
  formatTomanInput,
  parseTomanInputToRial,
  toFaDigits,
  toEnDigits,
} from "@core/formatting";
import { useCatalogProductsQuery } from "@modules/inventory/hooks/useCatalog";
import { useStockQuery } from "@modules/inventory/hooks/useMoves";
import { faErrorMap } from "@core/validation";
import { PLAN_FIRST, PLAN_GAPS, PAYMENT_PRESETS, PAYMENT_KIND_LABELS } from "../constants";
import {
  createOrderSchema,
  quotePlanSchema,
  updateOrderSchema,
  type CreateOrderInput,
  type UpdateOrderInput,
} from "../schemas/order.schema";
import { useCreateOrderMutation, useUpdateOrderMutation } from "../hooks/useOrderMutations";
import { useOrderPreviewQuery, type OrderPreviewParams } from "../hooks/useOrders";
import { useAccountsQuery } from "@modules/customers/hooks/useAccounts";
import { useAccountQuery } from "@modules/customers/hooks/useAccount";
import { AccountForm } from "@modules/customers/components/AccountForm";
import { QuoteCustomerDialog } from "./QuoteCustomerDialog";
import type { QuoteCustomer } from "../schemas/quote-customer.schema";
import { QuoteLauncher } from "./QuoteLauncher";
import { QuotePlanEditor } from "./QuotePlanEditor";
import { invoiceAmount } from "../lib/invoiceDisplay";
import { invoiceProfit } from "../lib/invoiceProfit";
import { presetToParams, type PlanParams } from "../services/planGenerator";
import type { OrderDetail, OrderDetailNoMoney, PlanRow } from "../types/order.types";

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
  canEditUnitPrice?: boolean;
  quoteRole?: "management" | "sales" | "salesManager";
  inline?: boolean;
  onSaved?: (order: OrderDetail | OrderDetailNoMoney) => void;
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
  contactId: string;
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
  first: "15d" | "1m" | "2m" | "3m";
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
  contactId: "",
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
const quoteSteps = ["مشتری", "اقلام", "تخفیف و هزینه‌ها", "شرایط پرداخت", "ارسال"];
const quoteHeadings = ["مشتری", "اقلام پیش‌فاکتور", "تخفیف و هزینه‌های جانبی", "شیوه پرداخت مشتری"];
const quoteItemColumns = ["محصول", "رنگ", "مقدار", "فی (تومان)", "مبلغ", "موجودی", "حذف"];
const quoteProductLines = [{ key: "prod", label: "تولیدی" }, { key: "agency", label: "نمایندگی" }];

/** مقدار عددی فیلد متن — رشته خالی/نامعتبر به NaN (خطای اعتبارسنجی). */
function num(v: string): number {
  return v.trim().length === 0 ? Number.NaN : Number(toEnDigits(v).replace(/[,٬]/g, "").replace("٫", "."));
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
  canEditUnitPrice = false,
  quoteRole,
  inline = false,
  onSaved,
}: OrderFormDialogProps) {
  const editing = order !== null;
  const launchQuote = quoteRole !== undefined;
  const toast = useToast();
  const [tab, setTab] = useState(0);
  const [items, setItems] = useState<ItemForm[]>(
    order ? itemsFromOrder(order) : [{ ...EMPTY_ITEM }],
  );
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    accountId: order?.accountId ?? accountId ?? "",
    contactId: order?.contactId ?? "",
    line: order?.line ?? "prod",
    discPct: order && "discPct" in order ? String(order.discPct) : "0",
    discAmt: order && "discAmt" in order ? formatTomanInput(order.discAmt) : "0",
    ship: order && "ship" in order ? formatTomanInput(order.ship) : "0",
    install: order && "install" in order ? formatTomanInput(order.install) : "0",
    validDays: String(order?.validDays ?? 3),
    note: order?.note ?? "",
    preset: order?.preset ?? (launchQuote ? "3chq" : ""),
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
  const [discountMode, setDiscountMode] = useState<"pct" | "amt">(
    () => order && "discAmt" in order && order.discAmt && !order.discPct ? "amt" : "pct",
  );
  const [quoteBuilder, setQuoteBuilder] = useState<PlanParams>(() => {
    const preset = PAYMENT_PRESETS.find((item) => item.key === form.preset);
    return preset ? presetToParams(preset) : order?.planBuilder
      ?? { pre: 30, preMode: "pct", preAmt: 0, rest: "cheque", n: 3, gap: "1m", first: "1m" };
  });
  const [manualPlan, setManualPlan] = useState<PlanRow[] | null>(() => {
    if (!order || !("calc" in order)) return null;
    return order.quotePlan ?? (!order.preset && !order.planBuilder && order.invoicePlan?.length ? order.invoicePlan : null);
  });
  const [search, setSearch] = useState("");
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [quoteCustomers, setQuoteCustomers] = useState<QuoteCustomer[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const createOrder = useCreateOrderMutation();
  const updateOrder = useUpdateOrderMutation();
  const accounts = useAccountsQuery({ page: 1, pageSize: 200, q: "", includeInactive: false, active: true });
  const customer = useAccountQuery(launchQuote && form.accountId ? form.accountId : null);
  const contacts = customer.data?.contacts ?? [];
  const contactId = form.contactId || contacts[0]?.id || "";
  const quoteCustomer = quoteCustomers.find((entry) => entry.id === form.accountId);
  const attachedLeadId = quoteCustomer?.leadId ?? leadId;
  const catalog = useCatalogProductsQuery(true, launchQuote ? "quote" : undefined);
  const stock = useStockQuery("depot", launchQuote);
  const pending = createOrder.isPending || updateOrder.isPending;

  const productOf = (id: string) => catalog.data?.items.find((p) => p.id === id);
  const quoteLine = productOf(items.find((item) => item.productId)?.productId ?? "")?.line === "agency" ? "agency" : "prod";
  const line = launchQuote ? quoteLine : form.line;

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
    setItems((rows) => rows.length > 1 ? rows.filter((_, i) => i !== index) : launchQuote ? [{ ...EMPTY_ITEM }] : rows);
  };

  const buildItems = (incompleteDraft = false) =>
    items.filter((item) => !launchQuote || item.productId).map((it) => ({
      ...(it.id.length > 0 ? { id: it.id } : {}),
      productId: it.productId.trim(),
      qty: incompleteDraft ? num(it.qty) || 0 : num(it.qty),
      price: incompleteDraft ? num(it.price) || 0 : num(it.price),
      discount: it.discount.trim().length === 0 ? 0 : num(it.discount),
      color: it.color.trim(),
      ...(canRecordCosts ? { unitCost: it.unitCost ? parseTomanInputToRial(it.unitCost) : null } : {}),
    }));

  const planBuilder = useMemo(() => {
    if (launchQuote) return form.preset ? undefined : quoteBuilder;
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
  }, [customPlan, builder, form.preset, launchQuote, quoteBuilder]);

  const previewParams: OrderPreviewParams | null = useMemo(() => {
    if (!launchQuote && tab !== 3) return null;
    const built = buildItems();
    const valid = built.length > 0 && built.every((it) => it.productId.length > 0 && it.qty > 0 && it.price > 0);
    if (!valid) return null;
    return {
      line,
      items: built as OrderPreviewParams["items"],
      discPct: num(form.discPct) || 0,
      discAmt: parseTomanInputToRial(form.discAmt) || 0,
      ship: parseTomanInputToRial(form.ship) || 0,
      install: parseTomanInputToRial(form.install) || 0,
      noVat: form.noVat,
      validDays: Math.max(1, Math.round(num(form.validDays) || 3)),
      preset: customPlan ? "" : form.preset,
      ...(planBuilder ? { planBuilder: {
        ...planBuilder, preAmt: planBuilder.preMode === "amt" ? Math.max(1, planBuilder.preAmt) : planBuilder.preAmt,
      } } : {}),
    };
    // buildItems از items/form مشتق است؛ وابستگی‌های مستقیم کافی‌اند.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, items, form, customPlan, planBuilder, canRecordCosts, launchQuote, line]);

  const preview = useOrderPreviewQuery(previewParams, launchQuote);

  /** خطای هر فیلد را به تب مربوطه نگاشت می‌کند (UX). */
  const tabOfError = (key: string): number => {
    if (key.startsWith("items")) return 1;
    if (["discPct", "discAmt", "ship", "install", "validDays", "noVat", "note", "directExpenses"].includes(key)) return 2;
    if (key.startsWith("plan") || key === "preset") return 3;
    return 0;
  };

  const handleSave = (submit: boolean): void => {
    setFieldErrors({});
    const finish = (saved: OrderDetail | OrderDetailNoMoney) => {
      if (launchQuote) {
        const message = submit ? "پیش‌فاکتور ارسال شد." : editing && order.stage > 1
          ? "تغییرات ذخیره شد." : "پیش‌نویس ذخیره شد.";
        toast.push(message, "success");
      }
      if (editing) onSaved?.(saved);
      onClose();
    };
    if (submit && form.accountId.length === 0) {
      setFieldErrors({ accountId: "برای ارسال پیش‌فاکتور، مشتری را انتخاب کنید." });
      setTab(0);
      return;
    }

    if (editing && order !== null) {
      const quoteDraft = launchQuote && order.stage === 1 && !submit;
      const payload: UpdateOrderInput = {
        accountId: form.accountId.length > 0 ? form.accountId : null,
        ...(launchQuote ? { contactId: contactId || null, quotePlan: manualPlan, reviewVersion: order.updatedAt } : {}),
        ...(quoteCustomer ? { leadId: quoteCustomer.leadId } : {}),
        ...(quoteDraft ? { quoteDraft } : {}),
        ...(submit ? { submit: true } : {}),
        line,
        items: buildItems(quoteDraft) as UpdateOrderInput["items"],
        ...(canRecordCosts ? { directExpenses: form.directExpenses ? parseTomanInputToRial(form.directExpenses) : null } : {}),
        discPct: num(form.discPct),
        discAmt: parseTomanInputToRial(form.discAmt),
        ship: parseTomanInputToRial(form.ship),
        install: parseTomanInputToRial(form.install),
        noVat: form.noVat,
        validDays: num(form.validDays),
        note: form.note.trim(),
        preset: customPlan ? "" : form.preset,
        ...(launchQuote ? { planBuilder: planBuilder ?? null } : planBuilder ? { planBuilder } : {}),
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
      updateOrder.mutate({ id: order.id, data: parsed.data }, { onSuccess: finish });
      return;
    }

    const quoteDraft = launchQuote && !submit;
    const payload: CreateOrderInput = {
      ...(form.accountId.length > 0 ? { accountId: form.accountId } : {}),
      ...(launchQuote && contactId ? { contactId } : {}),
      ...(attachedLeadId ? { leadId: attachedLeadId } : {}),
      line,
      items: buildItems(quoteDraft) as CreateOrderInput["items"],
      ...(quoteDraft ? { quoteDraft } : {}),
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
      ...(launchQuote && manualPlan ? { quotePlan: manualPlan } : {}),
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
    createOrder.mutate(parsed.data, { onSuccess: finish });
  };

  const serverError = createOrder.error?.message ?? updateOrder.error?.message ?? null;
  const priceReady = previewParams !== null;
  const calc = priceReady ? preview.data?.calc : undefined;
  const rows = manualPlan ?? preview.data?.plan.rows ?? [];
  const planReady = Boolean(calc && rows.length && !preview.isPlaceholderData && !preview.isError
    && rows.reduce((total, row) => total + row.amount, 0) === calc.total
    && (!manualPlan || quotePlanSchema.safeParse(manualPlan).success)
    && (!planBuilder || planBuilder.preMode !== "amt" || planBuilder.preAmt > 0));
  const discountCap = preview.data?.discountCap;
  const discountPct = calc?.sub ? Math.round(calc.disc * 1000 / calc.sub) / 10 : 0;
  const overDiscount = typeof discountCap === "number" && Math.max(num(form.discPct) || 0, discountPct) > discountCap;
  const completion = [Boolean(form.accountId), priceReady, Boolean(calc) && !preview.isPlaceholderData && !overDiscount, planReady];
  const missing = completion.filter((completed) => !completed).length;
  const quoteProfit = calc && canRecordCosts ? invoiceProfit(calc.net, {
    directExpenses: form.directExpenses ? parseTomanInputToRial(form.directExpenses) : null,
    items: buildItems(),
  }).net : null;
  // قالب مشترک با فرم «ثبت خرید» (PurchaseEditor): کارت‌های ساده با عنوان h2، بدون نوار مراحل.
  const quoteCards = ["card buy-info quote-info", "card", "card", "card buy-payment"];
  const stepProps = (index: number) => launchQuote ? {
    id: "pf-s" + (index + 1), className: quoteCards[index] + " pf-s",
  } : { role: "tabpanel", hidden: tab !== index, className: index === 1 ? "stack gap-2" : "stack gap-3" };
  const stepHeader = (index: number) => launchQuote && index > 0 && <h2>
    {index === 3 && <span className="buy-payment-icon" aria-hidden="true">✓</span>} {quoteHeadings[index]}
  </h2>;
  const footer = <div className="flex flex-wrap items-center gap-2">
    <Button type="button" variant="ghost" size="sm" onClick={() => setTab((t) => Math.max(0, t - 1))} disabled={tab === 0 || pending}>مرحله قبل</Button>
    <Button type="button" variant="ghost" size="sm" onClick={() => setTab((t) => Math.min(TABS.length - 1, t + 1))} disabled={tab === TABS.length - 1 || pending}>مرحله بعد</Button>
    <span className="grow" />
    <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>انصراف</Button>
    <Button type="button" variant="ghost" isLoading={pending} onClick={() => handleSave(false)}>{editing ? "ذخیره تغییرات" : "ذخیره پیش‌نویس"}</Button>
    {!editing && <Button type="button" isLoading={pending} onClick={() => handleSave(true)}>ثبت و ارسال برای تأیید</Button>}
  </div>;

  const content = <>
      <form
        id="order-form"
        className={launchQuote ? "quote-form buy-form" : "stack gap-4"}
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

        {launchQuote ? null
          : <nav className="seg-tabs" role="tablist" aria-label="بخش‌های پیش‌فاکتور">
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
        </nav>}

        {/* ۱) مشتری */}
        <section aria-label="مشتری" {...stepProps(0)}>
          {stepHeader(0)}
          <div className={launchQuote ? "quote-info-fields" : "grid gap-4 sm:grid-cols-2"}>
            {!launchQuote && <div className="field">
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
            </div>}
            <div className="field">
              <label className="field-label" htmlFor="order-account">
                {launchQuote ? "مشتری" : "مشتری (حساب)"}
              </label>
              <select
                id="order-account"
                className="select"
                value={form.accountId}
                onChange={(e) => setForm((f) => ({ ...f, accountId: e.target.value, contactId: "" }))}
                disabled={pending}
              >
                <option value="">{launchQuote ? "انتخاب مشتری" : "— بدون مشتری (بعداً) —"}</option>
                {quoteCustomer && !accountOptions.some((entry) => entry.id === quoteCustomer.id) &&
                  <option value={quoteCustomer.id}>{quoteCustomer.name}</option>}
                {accountOptions.filter((account) => !launchQuote || account.kind !== "unknown" || account.id === form.accountId).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name.length > 0 ? a.name : a.id}{launchQuote && a.city ? " — " + a.city : ""}
                  </option>
                ))}
              </select>
              {fieldErrors.accountId ? (
                <p className="field-error" role="alert">
                  {fieldErrors.accountId}
                </p>
              ) : null}
            </div>
            {launchQuote && <label className="field"><span>پیش‌فاکتور به نام</span>
              <select className="select" id="order-contact" value={contactId} disabled={pending || !form.accountId}
                onChange={(event) => setForm((prior) => ({ ...prior, contactId: event.target.value }))}>
                {!contacts.length && <option value="">—</option>}
                {contacts.map((contact) => <option value={contact.id} key={contact.id}>{contact.name} — {contact.role}</option>)}
              </select>
            </label>}
          </div>
          {launchQuote ? <button type="button" className="linkish pf-new-customer" data-newcust
            onClick={() => setNewCustomerOpen(true)} disabled={pending}>افزودن مشتری تازه</button> : <>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="ghost" size="sm" onClick={() => setNewCustomerOpen(true)} disabled={pending}>
              {launchQuote ? "افزودن مشتری تازه" : "+ مشتری جدید"}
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
          </>}
        </section>

        {/* ۲) اقلام */}
        <section aria-label="اقلام" {...stepProps(1)}>
          {stepHeader(1)}
          {launchQuote ? <div className="quote-items" id="quote-items"><table className="data-table buy-table">
            <thead><tr>{quoteItemColumns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{items.map((item, i) => {
              const product = productOf(item.productId);
              const qty = num(item.qty);
              const price = num(item.price);
              const free = stock.data?.find((row) => row.itemId === item.productId)?.free ?? 0;
              const productColors = Array.isArray(product?.colors) ? product.colors as string[] : [];
              const invalid = product && (!(qty > 0) || !(price > 0));
              return <tr key={item.key} className={invalid ? "pf-item-invalid" : undefined}>
                <td data-label="محصول"><select id={`item-product-${i}`} className="select" aria-label="محصول" data-it={i} data-k="pid"
                  value={item.productId} disabled={pending} onChange={(event) => {
                    const next = productOf(event.target.value);
                    const colors = Array.isArray(next?.colors) ? next.colors : [];
                    setItem(i, { productId: event.target.value, price: String(next?.price ?? ""), color: colors[0] ?? "", unitCost: "" });
                  }}>
                  <option value="">انتخاب محصول</option>
                  {quoteProductLines.map(({ key, label }) => <optgroup label={label} key={key}>
                    {catalog.data?.items.filter((product) => product.line === key).map((product) =>
                      <option value={product.id} key={product.id}>{product.name} — {product.code}</option>)}
                  </optgroup>)}
                </select>{invalid && <small className="red-t">مقدار و فی باید بیشتر از صفر باشند.</small>}</td>
                <td data-label="رنگ"><select className="select" id={`item-color-${i}`} aria-label="رنگ" data-it={i} data-k="color"
                  value={item.color} disabled={pending} onChange={(event) => setItem(i, { color: event.target.value })}>
                  {productColors.length ? productColors.map((color) => <option key={color}>{color}</option>) : <option value="">—</option>}
                </select></td>
                <td data-label="مقدار"><span className="os-qty"><input id={`item-qty-${i}`} className="input" inputMode="decimal" aria-label="مقدار"
                  data-it={i} data-k="qty" value={item.qty} disabled={pending} onChange={(event) => setItem(i, { qty: event.target.value })} />
                  <small>{product?.unit}</small></span></td>
                <td data-label="فی (تومان)"><MoneyInput id={`item-price-${i}`} value={formatTomanInput(item.price)} aria-label="فی"
                  onChange={(value) => setItem(i, { price: value ? String(parseTomanInputToRial(value)) : "" })} disabled={pending} />
                  {typeof product?.price === "number" && price < product.price && <small className="orange-t">
                    کمتر از قیمت فهرست ({invoiceAmount(product.price)})
                  </small>}</td>
                <td data-label="مبلغ"><b>{invoiceAmount((qty || 0) * (price || 0))}</b></td>
                <td data-label="موجودی">{product && qty > 0 && stock.data && (free >= qty
                  ? <span className="chip green">موجود در انبار</span>
                  : product.line === "prod" ? <span className="chip orange">
                    {free > 0 && toFaDigits(Math.round(free)) + " موجود · "}{toFaDigits(Math.round(qty - free))} {product.unit} نیاز به تولید
                  </span> : <span className="chip red">کسری {toFaDigits(Math.round(qty - free))} {product.unit} (نمایندگی)</span>)}</td>
                <td data-label="حذف"><button type="button" className="btn subtle" data-del={i} aria-label="حذف ردیف"
                  disabled={pending} onClick={() => removeItem(i)}><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none"
                    stroke="currentColor" strokeWidth="1.6"><path d="M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v7m4-7v7" /></svg></button></td>
              </tr>;
            })}</tbody>
          </table></div> : items.map((it, i) => {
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
                    onChange={(value) => setItem(i, { price: value ? String(parseTomanInputToRial(value)) : "" })}
                    aria-label={canEditUnitPrice ? "فی" : "قیمت از کاتالوگ"}
                    readOnly={!canEditUnitPrice}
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
          {launchQuote ? <button type="button" className="btn" data-add data-add-item="" onClick={addItem} disabled={pending}>
            &#xFF0B; افزودن محصول
          </button> : <><Button type="button" variant="ghost" size="sm" onClick={addItem} disabled={pending}>
            + افزودن قلم
          </Button>
          <p className="field-hint">
            قیمت هر قلم از کاتالوگ محصول خوانده می‌شود و دستی تغییر نمی‌کند. تعداد می‌تواند
            اعشاری باشد (مثلاً ۱٫۵ مترمربع).
          </p>
          </>}
        </section>

        {/* ۳) تخفیف و هزینه */}
        <section aria-label="تخفیف و هزینه" {...stepProps(2)}>
          {stepHeader(2)}
          {launchQuote ? <>
            <div className="pf-disc">
              <div className="field"><span>تخفیف {typeof discountCap === "number" && <small className="muted">(سقف شما {toFaDigits(discountCap)}٪)</small>}</span><div className="pf-dm">
                <div className="ad-seg">{(["pct", "amt"] as const).map((mode) => <label className="ad-o" key={mode}>
                  <input type="radio" name="d-dm" value={mode} checked={discountMode === mode} onChange={() => {
                    setDiscountMode(mode);
                    setForm((prior) => ({ ...prior, discPct: mode === "pct" && calc?.sub ? String(Math.round(calc.disc * 100 / calc.sub)) : "0",
                      discAmt: mode === "amt" ? formatToman(calc?.disc ?? 0) : "0" }));
                  }} /><span>{mode === "pct" ? "درصد" : "مبلغ"}</span>
                </label>)}</div>
                {discountMode === "pct" ? <label className="os-qty"><input id="d-disc" className="input" inputMode="decimal" aria-label="درصد تخفیف"
                  value={form.discPct} disabled={pending} onChange={(event) => setForm((prior) => ({ ...prior, discPct: event.target.value }))} /><small>٪</small></label>
                  : <MoneyInput id="d-disca" aria-label="مبلغ تخفیف" value={form.discAmt} disabled={pending}
                    onChange={(discAmt) => setForm((prior) => ({ ...prior, discAmt }))} />}
              </div>
              {calc && calc.disc > 0 && <small className={overDiscount ? "red-t" : "muted"}>
                معادل {discountMode === "amt" ? toFaDigits(discountPct) + "٪" : invoiceAmount(calc.disc) + " تومان"}
                {overDiscount && " — بیشتر از سقف مجاز شما"}
              </small>}
              {(fieldErrors.discPct || fieldErrors.discAmt) && <p className="field-error" role="alert">{fieldErrors.discPct || fieldErrors.discAmt}</p>}</div>
              <MoneyInput id="d-ship" label="هزینه حمل" value={form.ship} error={fieldErrors.ship} disabled={pending}
                onChange={(ship) => setForm((prior) => ({ ...prior, ship }))} />
              <MoneyInput id="d-inst" label="هزینه نصب" value={form.install} error={fieldErrors.install} disabled={pending}
                onChange={(install) => setForm((prior) => ({ ...prior, install }))} />
              <label className="field"><span>اعتبار پیش‌فاکتور</span><select className="select" id="d-valid" value={form.validDays} disabled={pending}
                onChange={(event) => setForm((prior) => ({ ...prior, validDays: event.target.value }))}>
                {[1, 3, 7, 15].map((days) => <option key={days} value={days}>{toFaDigits(days)} روز</option>)}
              </select></label>
            </div>
            <label className="ld-ck"><input type="checkbox" id="d-novat" checked={form.noVat} disabled={pending}
              onChange={(event) => setForm((prior) => ({ ...prior, noVat: event.target.checked }))} /> بدون مالیات بر ارزش افزوده</label>
            <dl className="os-tot">
              <div><dt>جمع اقلام</dt><dd>{invoiceAmount(calc?.sub ?? 0)}</dd></div>
              {calc && calc.disc > 0 && <div><dt>تخفیف ({toFaDigits(discountPct)}٪)</dt><dd>−{invoiceAmount(calc.disc)}</dd></div>}
              {Number(parseTomanInputToRial(form.ship)) > 0 && <div><dt>هزینه حمل</dt><dd>{invoiceAmount(parseTomanInputToRial(form.ship))}</dd></div>}
              {Number(parseTomanInputToRial(form.install)) > 0 && <div><dt>هزینه نصب</dt><dd>{invoiceAmount(parseTomanInputToRial(form.install))}</dd></div>}
              <div><dt>مالیات</dt><dd>{calc?.vat ? invoiceAmount(calc.vat) : "ندارد"}</dd></div>
              <div><dt>جمع کل</dt><dd>{invoiceAmount(calc?.total ?? 0)} تومان</dd></div>
            </dl>
          </> : <>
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
          </>}
        </section>

        {/* ۴) پرداخت */}
        <section aria-label="پرداخت" {...stepProps(3)}>
          {stepHeader(3)}
          {launchQuote ? <>
            {calc && calc.total > 0 ? <QuotePlanEditor total={calc.total} builder={quoteBuilder} preset={form.preset}
              automaticRows={preview.data?.plan.rows ?? []} manualRows={manualPlan} pending={pending}
              onPreset={(preset) => {
                setForm((prior) => ({ ...prior, preset: preset.key }));
                setQuoteBuilder(presetToParams(preset));
                setManualPlan(null);
              }}
              onBuilder={(patch) => {
                setForm((prior) => ({ ...prior, preset: "" }));
                setQuoteBuilder((prior) => ({ ...prior, ...patch }));
                setManualPlan(null);
              }}
              onRows={setManualPlan} />
              : <p className="hint">اول اقلام را وارد کنید تا مبلغ کل معلوم شود.</p>}
            {preview.isError && <p className="field-error" role="alert">{preview.error.message}</p>}
            {Object.entries(fieldErrors).filter(([key]) => key.startsWith("quotePlan") || key.startsWith("planBuilder"))
              .slice(0, 1).map(([key, message]) => <p key={key} className="field-error" role="alert">{message}</p>)}
          </> : <>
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
          </>}
        </section>
        {launchQuote && <details className="buy-note" open={Boolean(form.note)}><summary>توضیحات برای مشتری (اختیاری)</summary>
          <textarea id="order-note" aria-label="توضیحات برای مشتری" rows={2} value={form.note} disabled={pending}
            placeholder="مثلاً زمان تحویل ۷ روز کاری پس از تأیید؛ نصب جداگانه محاسبه می‌شود"
            onChange={(event) => setForm((prior) => ({ ...prior, note: event.target.value }))} />
        </details>}

        {/* ۵) بازبینی */}
        {launchQuote && canRecordCosts && <details className="pf-profit card">
          <summary>سود خالص فاکتور · برآوردی · ریز محاسبه <strong id="pf-profit-value">
            {quoteProfit === null ? "بهای تمام‌شده ناقص است" : invoiceAmount(quoteProfit) + " تومان"}
          </strong></summary>
          <div className="grid2"><MoneyInput label="هزینهٔ مستقیم فاکتور (تومان، اختیاری)" name="directExpenses"
            value={form.directExpenses} onChange={(value) => setForm((draft) => ({ ...draft, directExpenses: value }))} /></div>
          <div className="grid2">{items.map((item, index) => {
            const product = productOf(item.productId);
            return product && <MoneyInput key={item.key} label={"بهای واحد · " + product.name + " · ردیف " + toFaDigits(index + 1)}
              name={"cost-" + index} value={item.unitCost} onChange={(value) => setItem(index, { unitCost: value })} />;
          })}</div>
          <p className="hint">فروش پس از تخفیف، با درآمد حمل و نصب و بدون مالیات، منهای بهای تمام‌شده و هزینه‌های مستقیم.</p>
        </details>}
        {launchQuote ? <>
          <p className="hint invoice-requirements" aria-live="polite">{missing ? `${toFaDigits(missing)} بخش مانده · ابتدا «${quoteSteps[completion.indexOf(false)]}» را تکمیل کنید`
            : quoteRole === "management" ? "آماده ذخیره" : "آماده ارسال"}</p>
          <div className="buy-footer" id="pf-s5"><strong className="invoice-total">جمع کل: {invoiceAmount(preview.data?.calc.total ?? 0)} تومان</strong>
            <div className="actions">
              <button type="button" className="btn" data-dsave="" aria-busy={pending || undefined}
                disabled={pending || Boolean(order && order.stage >= 2 && missing > 0)}
                onClick={() => handleSave(false)}>{editing && order.stage > 1 ? "ذخیره تغییرات" : "ذخیره پیش‌نویس"}</button>
              {(quoteRole === "sales" || quoteRole === "salesManager") && (!order || order.stage === 1) && <button type="button" className="btn primary" data-dsend=""
                aria-busy={pending || undefined} disabled={pending || missing > 0} onClick={() => handleSave(true)}>
                {quoteRole === "salesManager" ? "ارسال برای مدیریت" : "ارسال برای مدیر فروش"}</button>}
            </div>
          </div>
        </> : <section role="tabpanel" aria-label="بازبینی" hidden={tab !== 4} className="stack gap-3">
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
        </section>}
      </form>

      {newCustomerOpen ? launchQuote ? <QuoteCustomerDialog line={line} orderId={order?.id} onClose={() => setNewCustomerOpen(false)}
        onCreated={(created) => {
          setQuoteCustomers((current) => [...current, created]);
          setForm((f) => ({ ...f, accountId: created.id, contactId: created.contactId }));
          setSearch("");
          setNewCustomerOpen(false);
        }} /> : (
        <AccountForm
          open={newCustomerOpen}
          onClose={() => setNewCustomerOpen(false)}
          account={null}
          onCreated={(created) => {
            setForm((f) => ({ ...f, accountId: created.id, contactId: "" }));
            setNewCustomerOpen(false);
          }}
        />
      ) : null}
  </>;
  if (launchQuote || inline) {
    const editor = <div className="purchase-editor quote-editor">
      <header className="page-head"><h1 id="quote-launcher-title">{editing && order.stage > 1 ? "اصلاح پیش‌فاکتور" : "ثبت پیش‌فاکتور"}
        {order && <> <bdi>{toFaDigits(order.id)}</bdi></>}</h1>
        <button type="button" className="buy-back" onClick={onClose} disabled={pending}>‹ بازگشت</button></header>
      {content}
      {!launchQuote && footer}
    </div>;
    if (!open) return null;
    return inline ? editor : <QuoteLauncher open onClose={onClose}>{editor}</QuoteLauncher>;
  }
  return <Dialog open={open} onClose={onClose} size={editing ? "lg" : "full"}
    title={editing ? `ویرایش پیش‌فاکتور ${order?.id}` : "پیش‌فاکتور جدید"}
    description={editing ? "ویرایش فقط در مراحل ۱ تا ۵ مجاز است (سرور بررسی می‌کند)."
      : "بخش‌ها را به ترتیب پر کنید؛ در پایان پیش‌نویس را ذخیره یا برای تأیید ارسال کنید."}
    footer={footer}>{content}</Dialog>;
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
