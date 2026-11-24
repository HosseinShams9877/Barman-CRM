/**
 * آزمون MoneyInput — ورودی تومان با قالب‌بندی زنده (CD-66).
 */
import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MoneyInput } from "./MoneyInput";

function Wrapper({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <MoneyInput id="money" label="مبلغ" value={value} onChange={setValue} />;
}

describe("MoneyInput — تومان با کاما", () => {
  it("تایپ ارقام خام → نمایش با جداکننده سه‌تایی", () => {
    render(<Wrapper />);
    const input = screen.getByLabelText("مبلغ") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "1250000" } });
    expect(input.value).toBe("1,250,000");
  });

  it("مقدار اولیهٔ فرمت‌شده حفظ می‌شود", () => {
    render(<Wrapper initial="50,000" />);
    expect((screen.getByLabelText("مبلغ") as HTMLInputElement).value).toBe("50,000");
  });

  it("متن خالی → مقدار خالی", () => {
    render(<Wrapper initial="1,000" />);
    const input = screen.getByLabelText("مبلغ") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
  });

  it("نشانگر بعد از همان تعداد رقم می‌ماند", async () => {
    render(<Wrapper initial="123" />);
    const input = screen.getByLabelText("مبلغ") as HTMLInputElement;
    input.setSelectionRange(3, 3);
    fireEvent.change(input, { target: { value: "1234" } });
    await waitFor(() => expect(input.value).toBe("1,234"));
    // چهار رقم تایپ‌شده → نشانگر بعد از رقم چهارم (انتهای متن).
    await waitFor(() => expect(input.selectionStart).toBe(5));
  });
});
