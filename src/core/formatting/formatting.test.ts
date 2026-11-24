/**
 * آزمون قالب‌بندی اعداد و مبالغ.
 *
 * تصمیم واحد (CD-66): ذخیره ریال، نمایش/ورودی تومان، ارقام لاتین و
 * جداکننده ویرگول — یک قالب در کل برنامه.
 */
import { describe, expect, it } from "vitest";
import { parseFaNumber, toEnDigits, toFaDigits } from "./digits";
import {
  formatNumber,
  formatToman,
  formatTomanInput,
  formatTomanTyping,
  formatTomanWithUnit,
  groupThousands,
  parseTomanInput,
  parseTomanInputToRial,
  rialToToman,
  tomanToRial,
} from "./money";
import { ROUND_STEP, roundToStep } from "./rnd";

describe("formatToman — تومان با ارقام لاتین و کاما", () => {
  it("ریال ÷ ۱۰ با جداکننده سه‌تایی ویرگول", () => {
    expect(formatToman(12_500_000)).toBe("1,250,000");
    expect(formatToman(1_250_000)).toBe("125,000");
    expect(formatToman(500_000)).toBe("50,000");
    expect(formatToman(0)).toBe("0");
  });

  it("گردسازی به نزدیک‌ترین تومان", () => {
    expect(formatToman(1_250_004)).toBe("125,000");
    expect(formatToman(1_250_005)).toBe("125,001");
  });

  it("ورودی نامعتبر ۰ می‌شود", () => {
    expect(formatToman(null)).toBe("0");
    expect(formatToman(undefined)).toBe("0");
    expect(formatToman("abc")).toBe("0");
  });

  it("نمایش با واحد تومان", () => {
    expect(formatTomanWithUnit(450_000)).toBe("45,000 تومان");
  });
});

describe("groupThousands / تبدیل واحد", () => {
  it("گروه‌بندی سه‌تایی با ویرگول", () => {
    expect(groupThousands("0")).toBe("0");
    expect(groupThousands("50000")).toBe("50,000");
    expect(groupThousands("1250000")).toBe("1,250,000");
    expect(groupThousands("-1250000")).toBe("-1,250,000");
  });

  it("ریال ↔ تومان", () => {
    expect(rialToToman(12_500_000)).toBe(1_250_000);
    expect(rialToToman(1_250_005)).toBe(125_001);
    expect(tomanToRial(1_250_000)).toBe(12_500_000);
    expect(tomanToRial(0)).toBe(0);
  });
});

describe("ورودی تومان — قالب‌بندی زنده و تحلیل", () => {
  it("formatTomanTyping فقط رقم‌ها را نگه می‌دارد و کاما می‌گذارد", () => {
    expect(formatTomanTyping("1250000")).toBe("1,250,000");
    expect(formatTomanTyping("۱۲۵۰۰۰۰")).toBe("1,250,000");
    expect(formatTomanTyping("1,250,000")).toBe("1,250,000");
    expect(formatTomanTyping(" 50 000 ")).toBe("50,000");
    expect(formatTomanTyping("")).toBe("");
  });

  it("formatTomanInput از ریال ذخیره‌شده", () => {
    expect(formatTomanInput(12_500_000)).toBe("1,250,000");
    expect(formatTomanInput(450_000)).toBe("45,000");
    expect(formatTomanInput(null)).toBe("");
    expect(formatTomanInput(undefined)).toBe("");
  });

  it("parseTomanInput کاما/ارقام فارسی/جداکننده فارسی را می‌پذیرد", () => {
    expect(parseTomanInput("1,250,000")).toBe(1_250_000);
    expect(parseTomanInput("۱۲۵٬۰۰۰")).toBe(125_000);
    expect(parseTomanInput("50000")).toBe(50_000);
    expect(Number.isNaN(parseTomanInput(""))).toBe(true);
    expect(Number.isNaN(parseTomanInput("abc"))).toBe(true);
  });

  it("round-trip: ریال → ورودی فرمت‌شده → ریال", () => {
    for (const rial of [0, 10, 450_000, 1_250_000, 12_500_000]) {
      expect(parseTomanInputToRial(formatTomanInput(rial))).toBe(rial);
    }
  });

  it("parseTomanInputToRial مقدار خالی → NaN (اعتبارسنجی اجباری)", () => {
    expect(Number.isNaN(parseTomanInputToRial(""))).toBe(true);
  });
});

describe("toFaDigits", () => {
  it("ارقام ASCII → فارسی", () => {
    expect(toFaDigits("1405/08/19")).toBe("۱۴۰۵/۰۸/۱۹");
    expect(toFaDigits(1234567)).toBe("۱۲۳۴۵۶۷");
  });

  it("null/undefined → رشته خالی", () => {
    expect(toFaDigits(null)).toBe("");
    expect(toFaDigits(undefined)).toBe("");
  });
});

describe("toEnDigits", () => {
  it("ارقام فارسی → ASCII", () => {
    expect(toEnDigits("۱۴۰۵/۰۸/۱۹")).toBe("1405/08/19");
  });

  it("جداکننده هزارگان فارسی حذف، جداکننده اعشار به نقطه", () => {
    expect(toEnDigits("۱٬۲۳۴٬۵۶۷")).toBe("1234567");
    expect(toEnDigits("۱۲٫۵")).toBe("12.5");
  });
});

describe("parseFaNumber", () => {
  it("اعداد فارسی", () => {
    expect(parseFaNumber("۱۲۳")).toBe(123);
    expect(parseFaNumber("۱٬۲۰۰")).toBe(1200);
    expect(parseFaNumber("۱۲٫۵")).toBe(12.5);
  });

  it("ورودی نامعتبر → ۰ (Demo: numIn)", () => {
    expect(parseFaNumber("")).toBe(0);
    expect(parseFaNumber("abc")).toBe(0);
    expect(parseFaNumber(null)).toBe(0);
  });
});

describe("formatNumber (Demo: num) — کمیت‌ها نه پول", () => {
  it("بدون اعشار: گرد به سه رقم", () => {
    expect(formatNumber(12.3456)).toBe("۱۲٫۳۴۶");
  });

  it("با d: دقیقاً d رقم اعشار", () => {
    expect(formatNumber(12.3456, 1)).toBe("۱۲٫۳");
    expect(formatNumber(12.3456, 2)).toBe("۱۲٫۳۵");
    expect(formatNumber(12, 2)).toBe("۱۲٫۰۰");
  });

  it("ورودی نامعتبر ۰", () => {
    expect(formatNumber(null, 2)).toBe("۰٫۰۰");
  });
});

describe("roundToStep (R-08)", () => {
  it("گردسازی به ضریب ۱۰۰٬۰۰۰ ریال", () => {
    expect(roundToStep(149999)).toBe(100000);
    expect(roundToStep(150000)).toBe(200000);
    expect(roundToStep(100000)).toBe(100000);
    expect(roundToStep(0)).toBe(0);
  });

  it("مقادیر منفی و نامعتبر", () => {
    expect(roundToStep(-149999)).toBe(-100000);
    expect(roundToStep(null)).toBe(0);
    expect(roundToStep("abc")).toBe(0);
  });

  it("ROUND_STEP برابر ۱۰۰۰۰۰ است", () => {
    expect(ROUND_STEP).toBe(100000);
  });
});
