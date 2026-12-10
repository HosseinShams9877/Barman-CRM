/**
 * آزمون بخش «شیوه پرداخت خرید» با طراحی مشترک بخش چک فاکتور فروش (QuotePlanEditor):
 * الگوها با نوار سهم، شرایط قرصی (radio) و جدول برنامه با وضعیت جمع و «درست کن».
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PurchaseEditor } from "./PurchaseEditor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@core/api", () => ({ apiFetch: vi.fn() }));
const { apiFetch } = await import("@core/api");

const SUPPLIERS = [{ id: "sup-1", name: "تأمین‌کننده آریا", kind: "raw", itemIds: ["mat-1"] }];
const MATERIALS = { items: [{ id: "mat-1", name: "گچ", code: "M1", unit: "کیلو", price: 90000 }] };

function renderEditor() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><PurchaseEditor buy={null} canApprove /></QueryClientProvider>);
}

async function fillLine() {
  fireEvent.change(await screen.findByRole("combobox", { name: "تأمین‌کننده" }), { target: { value: "sup-1" } });
  const picker = screen.getByRole("combobox", { name: "جست‌وجو و انتخاب قلم" });
  fireEvent.focus(picker);
  fireEvent.keyDown(picker, { key: "Enter" });
  fireEvent.change(screen.getByLabelText("مقدار"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("قیمت خرید واحد"), { target: { value: "100,000" } });
}

describe("PurchaseEditor — شیوه پرداخت با طراحی فاکتور فروش", () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockImplementation(async (url: string) => {
      if (url.startsWith("/api/suppliers")) return SUPPLIERS;
      if (url === "/api/catalog/materials") return MATERIALS;
      if (url.startsWith("/api/catalog/products")) return { items: [] };
      throw new Error("unexpected " + url);
    });
  });

  it("الگوها، شرایط قرصی و جدول برنامه را مثل فاکتور فروش نمایش می‌دهد", async () => {
    const { container } = renderEditor();
    await fillLine();
    expect(container.querySelector(".pay-plan .pf-payment .pf-pre")).not.toBeNull();
    expect(screen.getByRole("button", { name: /پیش‌پرداخت \+ ۳ چک/ })).toHaveAttribute("aria-pressed", "true");
    const count = screen.getByRole("radiogroup", { name: "تعداد چک" });
    expect(within(count).getByRole("radio", { name: "۳" })).toBeChecked();
    // ۳۰٪ نقد + ۳ چک = ۴ ردیف؛ جمع برنامه با جمع خرید برابر است.
    const table = container.querySelector("#buy-rows table") as HTMLTableElement;
    expect(table.tBodies[0]!.rows).toHaveLength(4);
    expect(container.querySelectorAll(".pf-bar i")).toHaveLength(4);
    expect(screen.getByText(/جمع ردیف‌ها با جمع خرید/)).toBeInTheDocument();

    fireEvent.click(within(count).getByRole("radio", { name: "۲" }));
    expect(table.tBodies[0]!.rows).toHaveLength(3);
  });

  it("پس از ویرایش دستی، اختلاف را نشان می‌دهد و «درست کن» آن را صفر می‌کند", async () => {
    const { container } = renderEditor();
    await fillLine();
    fireEvent.change(screen.getByLabelText("مبلغ پرداخت ردیف ۱"), { target: { value: "100,000" } });
    expect(container.querySelector("#buy-summary")).toHaveClass("bad");
    expect(screen.getByText(/ردیف‌ها را دستی تغییر داده‌اید/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "درست کن" }));
    expect(container.querySelector("#buy-summary")).toHaveClass("ok");
    fireEvent.click(screen.getByRole("button", { name: "برگرداندن به حالت خودکار" }));
    expect(screen.queryByText(/ردیف‌ها را دستی تغییر داده‌اید/)).toBeNull();
  });
});
