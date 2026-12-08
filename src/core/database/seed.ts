/**
 * Seed پایگاه داده توسعه — فاز ۲ (PHASE_02 §۳).
 *
 * داده‌های ساختاری و چند نمونهٔ توسعه را می‌سازد:
 *   - ۷ نقش ثابت Demo (کلیدها دقیقاً از app/core.js)
 *   - یک کاربر مدیر برای ورود اولیه
 *   - ردیف‌های singleton تنظیمات و rev
 *   - ۷ کلید فهرست ثابت (خالی)
 *
 * نمونه‌ها ساختگی هستند و با اجرای دوباره تغییر نمی‌کنند.
 *
 * اجرا: npx prisma db seed
 */
import bcrypt from "bcryptjs";
// پسوند صریح برای اجرای مستقیم با node --experimental-strip-types
import { ensureDefaultAccountTypes } from "./account-types.ts";
import { prisma } from "./client.ts";
import { ROLE_LABELS, ROLES } from "../permissions/matrix.ts";

/** ۷ نقش Demo — منبع: app/core.js ROLES + ROLE_LABELS (منبع واحد برچسب نقش) */
export const SEED_ROLES: ReadonlyArray<{ key: string; name: string }> = ROLES.map((key) => ({
  key,
  name: ROLE_LABELS[key],
}));

/** مقدارهای پیش‌فرض تنظیمات — منبع: meta.settings در Demo (داده ساختاری) */
export const SEED_SETTINGS = {
  vat: 10,
  validDays: 3,
  rate: 3,
  // admin هم‌سطح management است (PERMISSION_MATRIX فاز ۲: admin = ALL).
  // نکته CD-25: مقدار null در سطح کل ستون یا هر کلید نقش یعنی «نامحدود».
  discountCap: { admin: 100, sales: 3, salesManager: 8, management: 100, finance: 0 },
  company: {
    name: "بارمان",
    en: "BARMAN 3D WORKS",
    tagline: "تولیدکننده انواع دیوارپوش سه‌بعدی",
    phone: "۰۲۱-۴۴۰۰۰۰۰۰",
    address: "تهران، شهرک صنعتی",
    bale: "ble.ir/Barman3Dworks",
  },
} as const;

/** ۷ کلید فهرست ثابت — منبع: meta.lists در Demo */
export const SEED_LIST_KEYS = [
  "sources",
  "roles",
  "results",
  "lost",
  "projects",
  "channels",
  "waste",
] as const;

const ADMIN_NAME = process.env["SEED_ADMIN_NAME"] ?? "admin";
const ADMIN_PASSWORD =
  process.env["SEED_ADMIN_PASSWORD"] ?? "barman-admin-1405";
const ADMIN_ROLES = ["admin"];

/**
 * اجرای seed پایگاه داده توسعه.
 *
 * **فاز ۸ (اصلاح):** این تابع فقط زمانی اجرا می‌شود که seed.ts مستقیم
 * به‌عنوان اسکریپت اجرا شود (npx prisma db seed). اجرای آن در زمان
 * import ممنوع است چون prisma singleton را $disconnect می‌کند و همه
 * کوئری‌های بعدی برنامه را می‌شکند (گزارش فاز ۸ — مهاجرت).
 */
export async function seed(): Promise<void> {
  const now = Date.now();

  for (const role of SEED_ROLES) {
    await prisma.role.upsert({
      where: { key: role.key },
      update: { name: role.name },
      create: role,
    });
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  const admin = await prisma.user.upsert({
    where: { name: ADMIN_NAME },
    update: {},
    create: {
      name: ADMIN_NAME,
      title: "ادمین سیستم",
      off: false,
      passwordHash,
      passwordSalt: null,
      sessionVersion: 0,
      rev: 0,
      createdAt: now,
      updatedAt: now,
      roles: {
        create: ADMIN_ROLES.map((roleKey) => ({ roleKey })),
      },
    },
  });

  await prisma.setting.upsert({
    where: { id: 0 },
    update: {},
    create: { id: 0, ...SEED_SETTINGS, updatedAt: now, rev: 0 },
  });

  await prisma.rev.upsert({
    where: { key: "global" },
    update: {},
    create: { key: "global", value: 0, updatedAt: now },
  });

  await ensureDefaultAccountTypes();

  for (const key of SEED_LIST_KEYS) {
    await prisma.list.upsert({
      where: { key },
      update: {},
      create: { key, items: [], updatedAt: now, rev: 0 },
    });
  }

  await seedSamples(admin.id, now);
  console.log("Seeded structural data and development samples. Existing sample records were preserved.");
}

async function seedSamples(adminId: string, now: number) {
  const formatter = new Intl.DateTimeFormat("en-US-u-ca-persian", { timeZone: "Asia/Tehran", year: "numeric",
    month: "2-digit", day: "2-digit" });
  const date = (instant: number) => {
    const parts = formatter.formatToParts(instant);
    return ["year", "month", "day"].map((part) => parts.find(({ type }) => type === part)?.value).join("/");
  };
  const due = date(now + 7 * 86_400_000);
  await prisma.$transaction(async (db) => {
    const agent = await db.user.upsert({ where: { name: "sample-sales" }, update: {}, create: {
      name: "sample-sales", displayName: "نرگس بهرامی", title: "کارشناس فروش نمونه", createdAt: now, updatedAt: now,
      roles: { create: [{ roleKey: "sales" }] },
    } });
    const supplier = await db.supplier.upsert({ where: { id: "SUP-SEED-1" }, update: {}, create: {
      id: "SUP-SEED-1", name: "تأمین مصالح سپیدار", kind: "raw", phone: "02155501245", terms: "تسویه پس از تحویل", createdAt: now, updatedAt: now,
    } });
    const cement = await db.material.upsert({ where: { code: "SAMPLE-M01" }, update: {}, create: {
      code: "SAMPLE-M01", name: "سیمان سفید", unit: "کیلوگرم", price: 82_000, min: 15, createdAt: now, updatedAt: now,
    } });
    const pigment = await db.material.upsert({ where: { code: "SAMPLE-M02" }, update: {}, create: {
      code: "SAMPLE-M02", name: "رنگدانه خاکستری", unit: "کیلوگرم", price: 680_000, min: 2, createdAt: now, updatedAt: now,
    } });
    const panel = await db.product.upsert({ where: { code: "SAMPLE-P01" }, update: {}, create: {
      code: "SAMPLE-P01", name: "پنل بتنی موج", line: "prod", category: "پنل دیواری", unit: "متر مربع", price: 9_800_000,
      days: 3, colors: ["سفید", "خاکستری"], createdAt: now, updatedAt: now,
      bom: { create: [{ materialId: cement.id, qty: 9 }, { materialId: pigment.id, qty: 0.12, position: 1 }] },
    } });
    const brick = await db.product.upsert({ where: { code: "SAMPLE-P02" }, update: {}, create: {
      code: "SAMPLE-P02", name: "آجر دکوراتیو روشن", line: "agency", category: "آجر نما", unit: "متر مربع", price: 6_400_000,
      colors: ["کرم"], createdAt: now, updatedAt: now,
    } });
    const accounts = [
      { id: "AC-SEED-1", name: "استودیو معماری رویش", city: "تهران", phone: "02155502411", contact: "مریم امینی", kind: "company" },
      { id: "AC-SEED-2", name: "آرش کریمی", city: "کرج", phone: "02655502412", contact: "آرش کریمی", kind: "person" },
      { id: "AC-SEED-3", name: "گروه ساختمان سرو", city: "شیراز", phone: "07155502413", contact: "نازنین احمدی", kind: "company" },
    ];
    for (const { id, name, city, phone, contact, kind } of accounts) {
      await db.account.upsert({ where: { id }, update: {}, create: {
        id, name, city, kind: "customer", partyKind: kind, ownerId: agent.id, createdAt: now, updatedAt: now,
        phones: { create: { number: phone } }, contacts: { create: { name: contact, phone, role: "مدیر پروژه" } },
      } });
    }
    await db.lead.upsert({ where: { id: "LD-SEED-1" }, update: {}, create: {
      id: "LD-SEED-1", accountId: "AC-SEED-1", ownerId: agent.id, title: "بازسازی لابی", source: "معرفی مشتری",
      stage: "pf", line: "prod", area: 24, probability: 70, createdAt: now, updatedAt: now, interest: { create: { productId: panel.id } },
    } });
    await db.lead.upsert({ where: { id: "LD-SEED-2" }, update: {}, create: {
      id: "LD-SEED-2", accountId: "AC-SEED-3", ownerId: agent.id, title: "نمای فروشگاه", source: "سایت",
      stage: "raw", line: "agency", createdAt: now, updatedAt: now, interest: { create: { productId: brick.id } },
    } });
    await db.order.upsert({ where: { id: "PF-SEED-1" }, update: {}, create: {
      id: "PF-SEED-1", accountId: "AC-SEED-1", leadId: "LD-SEED-1", ownerId: agent.id, createdById: agent.id,
      stage: 2, noVat: true, stageAt: now, createdAt: now, updatedAt: now, due: now + 86_400_000,
      quotePlan: [{ kind: "cash", amount: 39_200_000, due: null, label: "واریز هنگام تأیید" }],
      items: { create: { productId: panel.id, qty: 4, price: panel.price, color: "سفید" } },
    } });
    await db.order.upsert({ where: { id: "PF-SEED-2" }, update: {}, create: {
      id: "PF-SEED-2", accountId: "AC-SEED-2", ownerId: agent.id, createdById: agent.id, stage: 6, noVat: true,
      stageAt: now, createdAt: now, updatedAt: now, due: now + 2 * 86_400_000, agreed: { t: now, how: "call" },
      quotePlan: [{ kind: "cheque", amount: 29_400_000, due, label: "چک مشتری" }],
      items: { create: { productId: panel.id, qty: 3, price: panel.price, color: "خاکستری" } },
      cheques: { create: { amount: 29_400_000, due, sayad: "1405071500012345", status: "hand", bank: "ملت", owner: "آرش کریمی", createdAt: now, updatedAt: now } },
    } });
    for (const [n, accountId, qty] of [[3, "AC-SEED-1", 2], [4, "AC-SEED-3", 5]] as const) {
      await db.order.upsert({ where: { id: `PF-SEED-${n}` }, update: {}, create: {
        id: `PF-SEED-${n}`, accountId, ownerId: agent.id, createdById: agent.id, stage: 5, noVat: true,
        stageAt: now, createdAt: now, updatedAt: now, due: now + 5 * 86_400_000,
        quotePlan: [{ kind: "cash", amount: qty * panel.price, due: null, label: "واریز هنگام تأیید" }],
        items: { create: { productId: panel.id, qty, price: panel.price, color: "سفید" } },
      } });
    }
    await db.job.upsert({ where: { id: "PJ-SEED-1" }, update: {}, create: {
      id: "PJ-SEED-1", productId: panel.id, qty: 4, color: "سفید", status: "plan", bomSnapshot: [], createdBy: adminId, createdAt: now, updatedAt: now,
    } });
    await db.buy.upsert({ where: { id: "BY-SEED-1" }, update: {}, create: {
      id: "BY-SEED-1", supplierId: supplier.id, kind: "raw", status: "req", total: 4_100_000, deliveryDue: due,
      createdBy: adminId, createdAt: now, updatedAt: now, items: { create: { materialId: cement.id, qty: 50, price: 82_000 } },
    } });
    await db.buy.upsert({ where: { id: "BY-SEED-2" }, update: {}, create: {
      id: "BY-SEED-2", supplierId: supplier.id, kind: "raw", status: "fin", total: 8_200_000, purchaseDate: date(now), deliveryDue: due,
      paymentPlan: [{ kind: "cash", amount: 4_100_000, due: date(now + 3 * 86_400_000), note: "" },
        { kind: "cheque", amount: 4_100_000, due, note: "" }],
      createdBy: adminId, createdAt: now, updatedAt: now, items: { create: { materialId: cement.id, qty: 100, price: 82_000 } },
      cheques: { create: { planIndex: 1, amount: 4_100_000, due, sayad: "1405071500054321", bank: "ملی", status: "issued", createdAt: now } },
    } });
    await db.buy.upsert({ where: { id: "BY-SEED-3" }, update: {}, create: {
      id: "BY-SEED-3", supplierId: supplier.id, kind: "raw", status: "ok", total: 6_150_000, purchaseDate: date(now), deliveryDue: due,
      paymentPlan: [{ kind: "cash", amount: 6_150_000, due: date(now + 2 * 86_400_000), note: "" }],
      createdBy: adminId, createdAt: now, updatedAt: now, items: { create: { materialId: cement.id, qty: 75, price: 82_000 } },
    } });
    // staff-data.js — سمت‌ها و کارکنان نمونه (نرخ‌ها به ریال).
    const positions = [["ceo", "مدیرعامل"], ["finance", "مدیر مالی"], ["sales", "کارشناس فروش"], ["worker", "نیروی تولید"],
      ["production", "مدیر تولید"], ["salesManager", "مدیر فروش"], ["warehouse", "نیروی انبار"]] as const;
    const positionIds = new Map<string, string>();
    for (const [key, name] of positions) {
      const hourly = key === "worker";
      const row = await db.staffPosition.upsert({ where: { name }, update: {}, create: {
        name, mode: hourly ? "hourly" : "fixed", hourly: hourly ? 2_000_000n : null, daily: hourly ? 16_000_000n : null } });
      positionIds.set(key, row.id);
    }
    const people = [["فرهودی", "ceo"], ["دبیری‌نژاد", "finance"], ["حسنی", "sales"], ["امیر", "sales"], ["تبرایی", "worker"],
      ["احسنی", "production"], ["معلمی", "salesManager"], ["عظمی", "warehouse"]] as const;
    for (const [index, [name, key]] of people.entries()) {
      await db.staffMember.upsert({ where: { id: `c0staff-seed-${index + 1}` }, update: {}, create: {
        id: `c0staff-seed-${index + 1}`, name, positionId: positionIds.get(key) ?? "" } });
    }
    // payroll — نمونه‌های حقوق دورهٔ ۱۴۰۵/۰۷/۱۸ تا ۱۴۰۵/۰۸/۱۷ (ریال).
    const payroll = [[1, 188_500_000n, 50_000_000n], [2, 197_000_000n, 0n], [3, 214_000_000n, 50_000_000n], [4, 222_500_000n, 0n]] as const;
    for (const [index, net, paid] of payroll) {
      const staffId = `c0staff-seed-${index}`;
      const member = await db.staffMember.findUnique({ where: { id: staffId }, include: { position: true } });
      if (!member) continue;
      const record = await db.payrollRecord.upsert({
        where: { staffId_start_end: { staffId, start: "1405/07/18", end: "1405/08/17" } }, update: {},
        create: { staffId, staffName: member.name, position: member.position.name, start: "1405/07/18", end: "1405/08/17",
          mode: "fixed", base: net, benefits: [], deduction: 0n, net },
      });
      if (paid > 0n && !(await db.payrollPayment.count({ where: { payrollId: record.id } }))) {
        await db.payrollPayment.create({ data: { payrollId: record.id, method: "transfer", amount: paid, date: "1405/08/20" } });
      }
    }
    const stock = [{ wh: "raw", item: cement.id, qty: 125 }, { wh: "raw", item: pigment.id, qty: 12 },
      { wh: "depot", item: panel.id, qty: 14, model: "موج باریک", color: "سفید", grade: "درجه یک" }];
    for (const [index, entry] of stock.entries()) {
      const id = `mv-seed-${index + 1}`;
      await db.move.upsert({ where: { id }, update: {}, create: { ...entry, id, kind: "open", at: now, byUserId: adminId, note: "موجودی ابتدای دوره" } });
    }
    await db.txn.upsert({ where: { id: "TX-SEED-1" }, update: {}, create: {
      id: "TX-SEED-1", kind: "هزینه — اجاره", direction: "expense", amount: 12_000_000, at: date(now),
      who: "انبار مرکزی", note: "اجاره انبار", byUserId: adminId, createdAt: now,
    } });
  }, { timeout: 30_000 });
}

// فقط هنگام اجرای مستقیم به‌عنوان اسکریپت (نه import). pathToFileURL در
// محیط مرورگر وجود ندارد (native-url shim در Next) — اگر این فایل از
// مسیر کلاینت import شود، ارزیابی ماژول نباید شکست بخورد.
let isMainModule = false;
try {
  const { pathToFileURL } = await import("node:url");
  isMainModule = import.meta.url === pathToFileURL(process.argv[1] ?? "").href;
} catch {
  isMainModule = false;
}
if (isMainModule) {
  seed()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error(e);
      await prisma.$disconnect();
      process.exitCode = 1;
    });
}
