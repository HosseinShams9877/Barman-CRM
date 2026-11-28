/**
 * آزمون سرویس انواع حساب — فاز ۱۰.
 *
 * سهام کلیدی:
 *  - فهرست مرتب با تعداد استفاده؛
 *  - ایجاد با کلید یکتا (تکرار → ۴۰۹)؛
 *  - ویرایش: نوع سیستمی unknown همیشه نام‌اختیاری می‌ماند؛
 *  - حذف: نوع سیستمی یا در حال استفاده → ۴۰۹؛
 *  - assertAccountType برای نوع نامعتبر → ۴۰۰.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@core/database/client", () => ({
  prisma: {
    accountType: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findFirst: vi.fn(),
    },
    account: { groupBy: vi.fn(), count: vi.fn() },
    $executeRaw: vi.fn(),
    // مورد نیاز برای side-effect.seed
    role: { upsert: vi.fn() },
    user: { findMany: vi.fn(), upsert: vi.fn(), count: vi.fn() },
    setting: { upsert: vi.fn() },
    rev: { upsert: vi.fn() },
    list: { upsert: vi.fn() },
    $disconnect: vi.fn(),
  },
}));

import { prisma } from "@core/database/client";
import {
  assertAccountType,
  createAccountType,
  deleteAccountType,
  listAccountTypes,
  updateAccountType,
} from "./account-type.service";

const mocked = vi.mocked(prisma) as unknown as {
  accountType: {
    findMany: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
  };
  account: { groupBy: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  $executeRaw: ReturnType<typeof vi.fn>;
};

const ROW = {
  key: "customer",
  label: "مشتری",
  sort: 1,
  requiresName: true,
  system: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocked.accountType.findFirst.mockResolvedValue({ sort: 3 });
});

describe("listAccountTypes", () => {
  it("مرتب بر اساس sort با تعداد استفاده", async () => {
    mocked.accountType.findMany.mockResolvedValue([
      ROW,
      { key: "unknown", label: "ناشناخته", sort: 9, requiresName: false, system: true },
    ]);
    mocked.account.groupBy.mockResolvedValue([
      { kind: "customer", _count: { _all: 5 } },
    ]);
    const rows = await listAccountTypes();
    expect(rows.map((r) => r.key)).toEqual(["customer", "unknown"]);
    expect(rows[0]?.usageCount).toBe(5);
    expect(rows[1]?.usageCount).toBe(0);
    expect(mocked.$executeRaw).not.toHaveBeenCalled();
  });

  it("فهرست خالی → بازیابی انواع اولیه پیش از پاسخ", async () => {
    const defaults = [
      ROW,
      { ...ROW, key: "supplier" },
      { ...ROW, key: "partner" },
      { ...ROW, key: "unknown", requiresName: false, system: true },
    ];
    mocked.accountType.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce(defaults);
    mocked.account.groupBy.mockResolvedValue([]);

    const rows = await listAccountTypes();

    expect(mocked.$executeRaw).toHaveBeenCalledTimes(1);
    expect(rows.map(({ key }) => key)).toEqual(["customer", "supplier", "partner", "unknown"]);
  });
});

describe("createAccountType", () => {
  it("کلید تکراری → ۴۰۹", async () => {
    mocked.accountType.findUnique.mockResolvedValue(ROW);
    await expect(
      createAccountType({ key: "customer", label: "مشتری", requiresName: true }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("کلید جدید ساخته می‌شود و sort بعدی می‌گیرد", async () => {
    mocked.accountType.findUnique.mockResolvedValue(null);
    mocked.accountType.create.mockResolvedValue({
      key: "vip",
      label: "مشتری ویژه",
      sort: 4,
      requiresName: true,
      system: false,
    });
    const row = await createAccountType({ key: "vip", label: "مشتری ویژه", requiresName: true });
    expect(row.key).toBe("vip");
    expect(mocked.accountType.create.mock.calls[0]?.[0]?.data).toMatchObject({ key: "vip", sort: 4 });
  });
});

describe("updateAccountType", () => {
  it("نوع سیستمی requiresName را همیشه false نگه می‌دارد", async () => {
    mocked.accountType.findUnique.mockResolvedValue({
      key: "unknown",
      label: "ناشناخته",
      sort: 9,
      requiresName: false,
      system: true,
    });
    mocked.accountType.update.mockResolvedValue({
      key: "unknown",
      label: "نامعلوم",
      sort: 9,
      requiresName: false,
      system: true,
    });
    await updateAccountType("unknown", { label: "نامعلوم", requiresName: true });
    expect(mocked.accountType.update.mock.calls[0]?.[0]?.data).toMatchObject({
      label: "نامعلوم",
      requiresName: false,
    });
  });
});

describe("deleteAccountType", () => {
  it("نوع سیستمی → ۴۰۹", async () => {
    mocked.accountType.findUnique.mockResolvedValue({ ...ROW, key: "unknown", system: true });
    await expect(deleteAccountType("unknown")).rejects.toMatchObject({ status: 409 });
  });

  it("نوع در حال استفاده → ۴۰۹", async () => {
    mocked.accountType.findUnique.mockResolvedValue(ROW);
    mocked.account.count.mockResolvedValue(2);
    await expect(deleteAccountType("customer")).rejects.toMatchObject({ status: 409 });
  });

  it("نوع بدون استفاده حذف می‌شود", async () => {
    mocked.accountType.findUnique.mockResolvedValue({ ...ROW, key: "vip" });
    mocked.account.count.mockResolvedValue(0);
    await deleteAccountType("vip");
    expect(mocked.accountType.delete).toHaveBeenCalledWith({ where: { key: "vip" } });
  });
});

describe("assertAccountType", () => {
  it("اعتبارسنجی نوع اولیه بدون درخواست قبلی فهرست", async () => {
    mocked.accountType.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(ROW);

    await expect(assertAccountType("customer")).resolves.toMatchObject({ key: "customer" });
    expect(mocked.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it("نوع نامعتبر → ۴۰۰", async () => {
    mocked.accountType.findUnique.mockResolvedValue(null);
    await expect(assertAccountType("nope")).rejects.toMatchObject({ status: 400 });
  });
});
