/**
 * آزمون فرم ایجاد/ویرایش حساب — PHASE_03 درگاه خروج ۵ (UI: حداقل یک تست به ازای فرم).
 *
 * قوانین Demo (با ارجاع — CLAUDE.md §۱۳):
 *  - نام حساب فقط وقتی kind !== unknown است اجباری می‌شود (lead-core.js:57).
 *  - شماره تلفن نرمال‌شده و ۱۱ رقمی (core.js:538 normPhone).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@core/errors";
import type { AccountDetail } from "../types/account.types";
import { AccountForm } from "./AccountForm";

vi.mock("@core/api", () => ({
  apiFetch: vi.fn(),
}));

const { apiFetch } = await import("@core/api");
const types = {
  items: [
    { key: "customer", label: "مشتری", requiresName: true },
    { key: "unknown", label: "ناشناخته", requiresName: false },
  ],
};

function renderForm(account: AccountDetail | null, onClose: () => void = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    onClose,
    ...render(
      <QueryClientProvider client={client}>
        <AccountForm open={true} onClose={onClose} account={account} />
      </QueryClientProvider>,
    ),
  };
}

function submitForm(): void {
  const form = document.getElementById("account-form");
  if (!form) throw new Error("فرم پیدا نشد.");
  fireEvent.submit(form as HTMLFormElement);
}

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
  vi.mocked(apiFetch).mockImplementation(async (url) =>
    url === "/api/account-types" ? types : { id: "AC-101" },
  );
});

describe("ایجاد حساب", () => {
  it("ثبت خالی (kind=customer) → خطای نام اجباری و بدون فراخوانی API (lead-core.js:57)", async () => {
    const { onClose } = renderForm(null);
    await screen.findByRole("option", { name: "مشتری" });
    submitForm();

    expect(screen.getByText("نام حساب برای این نوع اجباری است.")).toBeInTheDocument();
    expect((document.getElementById("account-name") as HTMLElement).getAttribute("aria-invalid")).toBe("true");
    const posts = vi
      .mocked(apiFetch)
      .mock.calls.filter(([u, init]) => u === "/api/customers" && (init as { method?: string })?.method === "POST");
    expect(posts).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("kind=unknown بدون نام → معتبر (سرنخ بدون حساب شناخته‌شده)", async () => {
    renderForm(null);

    await screen.findByRole("option", { name: "ناشناخته" });
    fireEvent.change(document.getElementById("account-kind") as HTMLElement, {
      target: { value: "unknown" },
    });
    submitForm();

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/api/customers", {
      method: "POST",
      json: expect.objectContaining({ name: "", kind: "unknown" }),
    }));
  });

  it("نام + تلفن → POST /api/customers با تلفن نرمال‌شده", async () => {
    const { onClose } = renderForm(null);

    await screen.findByRole("option", { name: "مشتری" });
    fireEvent.change(document.getElementById("account-name") as HTMLElement, {
      target: { value: "شرکت نمونه" },
    });
    const numberInput = document.querySelector(
      "input[id^='phone-number-']",
    ) as HTMLInputElement;
    fireEvent.change(numberInput, { target: { value: "09121234567" } });
    submitForm();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(apiFetch).toHaveBeenCalledWith("/api/customers", {
      method: "POST",
      json: {
        name: "شرکت نمونه",
        kind: "customer",
        active: true,
        address: "",
        city: "",
        email: "",
        nid: "",
        note: "",
        phones: [{ kind: "mobile", number: "09121234567" }],
        contacts: [],
      },
    });
  });

  it("۴۰۹ شماره تکراری → پیام سرور بدون بستن دیالوگ (order.js:288)", async () => {
    vi.mocked(apiFetch).mockImplementation(async (url) => {
      if (url === "/api/account-types") return types;
      throw new ApiError(409, "CONFLICT", "این شماره برای «شرکت رقیب» ثبت شده.");
    });
    const { onClose } = renderForm(null);

    await screen.findByRole("option", { name: "مشتری" });
    fireEvent.change(document.getElementById("account-name") as HTMLElement, {
      target: { value: "شرکت نمونه" },
    });
    submitForm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("شرکت رقیب");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("فهرست خالی قابل بارگیری مجدد است و نوع داینامیک هنگام ثبت فرستاده می‌شود", async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({
      items: [{ key: "vip", label: "مشتری ویژه", requiresName: false }],
    });
    renderForm(null);

    const select = screen.getByRole("combobox", { name: "نوع حساب" });
    const submit = screen.getByRole("button", { name: "ایجاد حساب" });
    await screen.findByText("فهرست انواع حساب خالی است.");
    expect(select).toBeEnabled();
    expect(submit).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "تلاش مجدد" }));
    await screen.findByRole("option", { name: "مشتری ویژه" });
    expect(select).toHaveValue("");
    fireEvent.change(select, { target: { value: "vip" } });
    fireEvent.click(submit);

    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/api/customers", {
      method: "POST",
      json: expect.objectContaining({ name: "", kind: "vip" }),
    }));
  });
});

describe("ویرایش حساب", () => {
  const ACCOUNT: AccountDetail = {
    id: "AC-101",
    name: "شرکت نمونه",
    kind: "customer",
    kindLabel: "مشتری",
    active: true,
    address: "تهران",
    city: "تهران",
    email: "",
    nid: "",
    note: "یادداشت",
    phones: [{ id: "p1", kind: "mobile", number: "09121234567" }],
    contacts: [],
    contactCount: 0,
    leadCount: 0,
    orderCount: 2,
    createdAt: 1,
  };

  it("ذخیره → PATCH /api/customers/AC-101 با مقادیر فرم", async () => {
    const { onClose } = renderForm(ACCOUNT);

    await screen.findByRole("option", { name: "مشتری" });
    fireEvent.change(document.getElementById("account-name") as HTMLElement, {
      target: { value: "شرکت نمونه (ویرایش)" },
    });
    submitForm();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(apiFetch).toHaveBeenCalledWith("/api/customers/AC-101", {
      method: "PATCH",
      json: expect.objectContaining({ name: "شرکت نمونه (ویرایش)", kind: "customer" }),
    });
  });
});
