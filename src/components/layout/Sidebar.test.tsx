import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROLE_LABELS, PERMISSION_MATRIX, type Role } from "@core/permissions";
import { Sidebar } from "./Sidebar";

const auth = vi.hoisted(() => ({ useMeQuery: vi.fn() }));
vi.mock("@modules/auth/hooks/useAuth", () => auth);
vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

function setRole(role: Role) {
  auth.useMeQuery.mockReturnValue({
    data: {
      id: role,
      name: ROLE_LABELS[role],
      roles: [role],
      permissions: PERMISSION_MATRIX[role],
    },
  });
}

function expectLink(label: string, href: string) {
  expect(screen.getByText(label).closest("a")).toHaveAttribute("href", href);
}

describe("منوی نقش‌های بارمان", () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it.each([
    ["admin", "کاربران و دسترسی‌ها", "/admin/users"],
    ["management", "گزارش مالی و سوددهی", "/reports#fin"],
    ["finance", "هزینه‌ها", "/finance/expenses"],
    ["sales", "پیش‌فاکتورها", "/invoices"],
    ["salesManager", "گزارش‌گیری سرنخ‌ها", "/reports#leads"],
    ["production", "فرمولاسیون محصولات", "/production/formulation"],
    ["depot", "آماده‌سازی و تحویل", "/orders?bucket=fulfillment"],
  ] as const)("%s: به نمای مخصوص نقش پیوند می‌دهد", (role, label, href) => {
    setRole(role);
    render(<Sidebar open onClose={() => {}} />);
    expectLink(label, href);
  });

  it("زیربخش فعال چک‌ها در پیوند مستقیم باز می‌شود", () => {
    setRole("finance");
    window.history.replaceState({}, "", "/finance#pay-c");
    render(<Sidebar open onClose={() => {}} />);
    const current = screen.getByRole("link", { name: "چک‌های پرداختنی", current: "page" });
    expect(current.closest("details")).toHaveAttribute("open");
    expect(screen.getByText("حسابداری").closest("details")).toHaveAttribute("open");
  });

  it("وضعیت گروه حسابداری پس از بارگذاری دوباره حفظ می‌شود", async () => {
    setRole("management");
    const view = render(<Sidebar open onClose={() => {}} />);
    const summary = screen.getByText("حسابداری").closest("summary")!;
    fireEvent.click(summary);
    await waitFor(() =>
      expect(sessionStorage.getItem("barman.panel-menu:management:management:accounting")).toBe(
        "open",
      ),
    );
    view.unmount();
    render(<Sidebar open onClose={() => {}} />);
    expect(screen.getByText("حسابداری").closest("details")).toHaveAttribute("open");
  });

  it("پیوندهای بدون مجوز پنهان هستند و کلیک روی پیوند منو را می‌بندد", () => {
    setRole("sales");
    const onClose = vi.fn();
    render(<Sidebar open onClose={onClose} />);
    expect(screen.queryByText("کاربران و دسترسی‌ها")).not.toBeInTheDocument();
    expect(screen.queryByText("حسابداری")).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: "سرنخ‌ها و پیگیری‌ها" });
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(link);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
