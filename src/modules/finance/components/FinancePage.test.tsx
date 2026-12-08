/**
 * آزمون صفحه مالی — PHASE_06 §۶ (UI: حداقل یک تست به ازای صفحه).
 *
 * FinancePage صاحب دیالوگ ثبت تراکنش است و onNewIncome/onNewExpense را به
 * گزارش‌های مطالبات/پرداختنی‌ها پاس می‌دهد.
 *
 * apiFetch مسیردهی می‌شود: /api/txns، /api/finance/receivables،
 * /api/finance/payables، /api/finance/cashflow.
 *
 * پوشش:
 *  - مسیرهای ثابت حسابداری و مسیرهای قدیمی دریافت و پرداخت پشتیبانی می‌شوند؛
 *  - دکمه «ثبت هزینه / دریافت» دیالوگ را باز می‌کند (فقط finance.edit)؛
 *  - نقش بدون finance.edit دکمه و دیالوگ ندارد.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@components/feedback";
import { ApiError } from "@core/errors";
import { FinancePage } from "./FinancePage";

vi.mock("@modules/auth/hooks/useAuth", () => ({
  useMeQuery: vi.fn(),
}));

vi.mock("@core/api", () => ({
  apiFetch: vi.fn(),
}));

const { useMeQuery } = await import("@modules/auth/hooks/useAuth");
const { apiFetch } = await import("@core/api");

const mockedUseMeQuery = vi.mocked(useMeQuery);

/** همه اندپوینت‌ها خالی — فقط ساختار صفحه بررسی می‌شود. */
let payloads: Record<string, unknown> = {
  "/api/txns?": { items: [], total: 0, page: 1, pageSize: 20 },
  "/api/finance/receivables": { groups: [] },
  "/api/finance/payables": { groups: [] },
  "/api/finance/cashflow": { months: [], rows: [] },
  "/api/finance/accounting?": { rows: [], today: "1405/09/16" },
  "/api/home/summary": { workspace: { now: 1794820000000 } },
};

function setUser(permissions: string[]): void {
  mockedUseMeQuery.mockReturnValue({
    data: { id: "u1", name: "ali", title: "کارشناس", roles: ["finance"], permissions, noMoney: false },
    isLoading: false,
  } as never);
}

function mockApi(): void {
  vi.mocked(apiFetch).mockImplementation(async (url: string) => {
    const entry = Object.entries(payloads).find(([prefix]) => url.startsWith(prefix));
    if (!entry) throw new ApiError(500, "INTERNAL", `unexpected ${url}`);
    return entry[1];
  });
}

function renderPage(permissions: string[] = ["finance.view", "finance.edit", "money.view"]): void {
  setUser(permissions);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <FinancePage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  vi.mocked(apiFetch).mockReset();
  mockedUseMeQuery.mockReset();
  mockApi();
});

describe("FinancePage", () => {
  it.each([
    ["rec", "حساب‌های دریافتنی", "در انتظار سررسید", "rec"],
    ["pay", "حساب‌های پرداختنی", "در انتظار سررسید", "pay"],
    ["rec-c", "چک‌های دریافتنی", "نیاز به تکمیل اطلاعات", "rec"],
    ["pay-c", "چک‌های پرداختنی", "نیاز به تکمیل اطلاعات", "pay"],
  ])("نمای ثابت حسابداری %s را برای نقش مالی باز می‌کند", async (hash, title, tab, direction) => {
    window.history.replaceState({}, "", "/finance#" + hash);
    renderPage();
    expect(screen.getByRole("heading", { name: title, level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: tab, pressed: true })).toBeInTheDocument();
    await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/api/finance/accounting?direction=" + direction));
  });

  it("دکمه ثبت هزینه/دریافت دیالوگ را باز می‌کند (finance.edit)", async () => {
    window.history.replaceState({}, "", "/finance#txns");
    renderPage();
    const btn = await screen.findByRole("button", { name: "ثبت هزینه / دریافت" });
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByRole("dialog", { name: "ثبت هزینه / دریافت متفرقه" })).toBeInTheDocument());
    // منوی ۸ نوع ثابت در دیالوگ موجود است
    const select = screen.getByLabelText("نوع تراکنش");
    expect(Array.from(select.querySelectorAll("option"))).toHaveLength(8);
  });

  it("نمای هزینه‌ها جهت جست‌وجو و ثبت را به هزینه محدود می‌کند", async () => {
    window.history.replaceState({}, "", "/finance#expenses");
    renderPage();
    await waitFor(() => expect(screen.getByRole("tab", { name: "هزینه‌ها", selected: true })).toBeInTheDocument());
    await waitFor(() => expect(vi.mocked(apiFetch).mock.calls.some(([url]) => url.includes("direction=expense"))).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "ثبت هزینه" }));
    const kind = await screen.findByLabelText("نوع تراکنش");
    expect([...kind.querySelectorAll("option")].some((option) => option.textContent.includes("دریافت"))).toBe(false);
  });

  it("نقش بدون finance.edit دکمه ثبت و دیالوگ را ندارد", async () => {
    window.history.replaceState({}, "", "/finance#txns");
    renderPage(["finance.view", "money.view"]);
    await waitFor(() => expect(screen.getByRole("tab", { name: "دریافت و پرداخت‌ها", selected: true })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "ثبت هزینه / دریافت" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
