import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict } from "@core/errors";
import type { DepotLocationCommand, DepotLocationInput } from "../schemas/depot-location.schema";

const select = { id: true, name: true, note: true, disabled: true, version: true } as const;

export async function listDepotLocations() {
  return { items: await prisma.depotLocation.findMany({
    where: { deletedAt: null }, select, orderBy: { name: "asc" },
  }) };
}

function nameKey(name: string) {
  return name.replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim().toLowerCase();
}

function locationError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") throw conflict("این نام قبلاً ثبت شده است.");
    if (error.code === "P2025") throw conflict("جایگاه حذف شده یا تغییر کرده است.");
  }
  throw error;
}

export async function createDepotLocation(input: DepotLocationInput) {
  try {
    return await prisma.depotLocation.create({ data: { ...input, nameKey: nameKey(input.name) }, select });
  } catch (error) {
    locationError(error);
  }
}

export async function changeDepotLocation(command: DepotLocationCommand) {
  try {
    return await prisma.depotLocation.update({
      where: { id: command.id, version: command.version, deletedAt: null },
      data: command.action === "delete"
        ? { deletedAt: BigInt(Date.now()), disabled: true, nameKey: null, version: { increment: 1 } }
        : { ...command.input, nameKey: nameKey(command.input.name), version: { increment: 1 } },
      select,
    });
  } catch (error) {
    locationError(error);
  }
}

/** Retain the receipt's label when the location is later renamed or deleted. */
export async function depotLocationSnapshot(db: Prisma.TransactionClient, id: string) {
  const location = await db.depotLocation.findFirst({
    where: { id, deletedAt: null, disabled: false },
    select: { id: true, name: true },
  });
  if (!location) throw badRequest("جایگاه انتخاب‌شده برای رسید جدید فعال نیست.");
  return { locationId: location.id, locationName: location.name };
}
