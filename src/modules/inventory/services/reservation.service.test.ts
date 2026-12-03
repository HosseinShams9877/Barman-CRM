/**
 * آزمون سرویس رزرو — Q-04 فعال‌شده با تأیید مالک (فاز ۹).
 *
 * سهام کلیدی:
 *  - computeReservedMap: تجمیع رزروهای فعال (app/core.js:207)؛
 *  - freeQtyOfStock: max(0, onHand − reserved) (app/core.js:213)؛
 *  - addReservation: افزایش تجمعی رزرو (order.js:753)؛
 *  - setOrderReservations: جایگزینی کامل رزرو در قطعی‌سازی (order.js:462)؛
 *  - releaseReservations: آزادسازی در تحویل/لغو (order.js:575).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@core/database/client", () => ({
  prisma: {
    stockExitLine: { groupBy: vi.fn(async () => []) },
    reservation: {
      groupBy: vi.fn(),
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
      findUnique: vi.fn(),
    },
    // مورد نیاز برای side-effect.seed که از طریق @core/database اجرا می‌شود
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
  addReservation,
  computeReservedMap,
  freeQtyOfStock,
  releaseReservations,
  reservedOf,
  reservationsOfOrder,
  setOrderReservations,
} from "./reservation.service";

const mocked = vi.mocked(prisma) as unknown as {
  reservation: {
    groupBy: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    deleteMany: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    upsert: ReturnType<typeof vi.fn>;
    findUnique: ReturnType<typeof vi.fn>;
  };
};

/** کلاینت جعلی تراکنش — همان شکل tx در سرویس. */
function fakeTx(): Record<string, unknown> {
  return {
    reservation: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("computeReservedMap — reserved در Demo (core.js:207)", () => {
  it("مجموع رزروها را به ازای محصول تجمیع می‌کند", async () => {
    mocked.reservation.groupBy.mockResolvedValue([
      { productId: "P1", _sum: { qty: 12 } },
      { productId: "P2", _sum: { qty: 3.5 } },
    ]);
    const map = await computeReservedMap();
    expect(reservedOf(map, "P1")).toBe(12);
    expect(reservedOf(map, "P2")).toBe(3.5);
    expect(reservedOf(map, "PX")).toBe(0);
  });

  it("سفارست مستثنی از محاسبه را فیلتر می‌کند (exceptOrder)", async () => {
    mocked.reservation.groupBy.mockResolvedValue([{ productId: "P1", _sum: { qty: 5 } }]);
    await computeReservedMap("PF-1201");
    expect(mocked.reservation.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { orderId: { not: "PF-1201" } } }),
    );
  });
});

describe("freeQtyOfStock — freeQty در Demo (core.js:213)", () => {
  it("max(0, onHand − reserved)", () => {
    expect(freeQtyOfStock(20, 5)).toBe(15);
    expect(freeQtyOfStock(5, 20)).toBe(0);
    expect(freeQtyOfStock(0, 0)).toBe(0);
  });
});

describe("addReservation — افزایش رزرو (order.js:753)", () => {
  it("مقدار موجود به رزرو اضافه می‌شود", async () => {
    const tx = fakeTx();
    (tx.reservation as { findUnique: ReturnType<typeof vi.fn> }).findUnique.mockResolvedValue({ qty: 7 });
    await addReservation(tx as never, "PF-1", "P1", 3, 1000);
    expect((tx.reservation as { upsert: ReturnType<typeof vi.fn> }).upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { orderId_productId: { orderId: "PF-1", productId: "P1" } }, update: { qty: 10 } }),
    );
  });

  it("مقدار غیرمثبتی نادیده گرفته می‌شود", async () => {
    const tx = fakeTx();
    await addReservation(tx as never, "PF-1", "P1", 0, 1000);
    expect((tx.reservation as { create: ReturnType<typeof vi.fn> }).create).not.toHaveBeenCalled();
    expect((tx.reservation as { upsert: ReturnType<typeof vi.fn> }).upsert).not.toHaveBeenCalled();
  });
});

describe("setOrderReservations — جایگزینی در قطعی‌سازی (order.js:462)", () => {
  it("ابتدا حذف کامل سپس ایجاد ردیف‌های جدید", async () => {
    const tx = fakeTx();
    await setOrderReservations(
      tx as never,
      "PF-1",
      [{ productId: "P1", qty: 4 }, { productId: "P2", qty: 0 }],
      1000,
    );
    expect((tx.reservation as { deleteMany: ReturnType<typeof vi.fn> }).deleteMany).toHaveBeenCalledWith({ where: { orderId: "PF-1" } });
    // qty صفر ایجاد نمی‌شود
    expect((tx.reservation as { create: ReturnType<typeof vi.fn> }).create).toHaveBeenCalledTimes(1);
  });
});

describe("releaseReservations — آزادسازی (order.js:575)", () => {
  it("همه رزروهای سفارش حذف می‌شوند", async () => {
    const tx = fakeTx();
    await releaseReservations(tx as never, "PF-1");
    expect((tx.reservation as { deleteMany: ReturnType<typeof vi.fn> }).deleteMany).toHaveBeenCalledWith({ where: { orderId: "PF-1" } });
  });
});

describe("reservationsOfOrder — نمایش ستون رزرو", () => {
  it("نگاشت productId → qty برمی‌گرداند", async () => {
    mocked.reservation.findMany.mockResolvedValue([
      { productId: "P1", qty: 6 },
      { productId: "P2", qty: 1.5 },
    ]);
    const map = await reservationsOfOrder("PF-1");
    expect(map).toEqual({ P1: 6, P2: 1.5 });
  });
});
