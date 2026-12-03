import { Prisma } from "@prisma/client";
import { prisma } from "@core/database/client";
import { badRequest, conflict, notFound } from "@core/errors";
import type { PayMode, SaveStaff, StaffDirectory, StaffRates } from "../schemas/staff.schema";

function rates(row: { hourly: bigint | null; daily: bigint | null; fixed: bigint | null }): StaffRates {
  return { hourly: row.hourly === null ? null : Number(row.hourly), daily: row.daily === null ? null : Number(row.daily), fixed: row.fixed === null ? null : Number(row.fixed) };
}

export async function listStaff(): Promise<StaffDirectory> {
  const [positions, employees] = await Promise.all([
    prisma.staffPosition.findMany({ orderBy: { name: "asc" } }),
    prisma.staffMember.findMany({ orderBy: { name: "asc" } }),
  ]);
  return {
    positions: positions.map((row) => ({ ...row, ...rates(row), mode: row.mode as PayMode })),
    employees: employees.map((row) => ({ ...row, ...rates(row), mode: row.mode as PayMode | null })),
  };
}

export async function saveStaff(input: SaveStaff) {
  const { id, name, mode } = input;
  const data = {
    name, mode,
    hourly: input.hourly === null ? null : BigInt(input.hourly),
    daily: input.daily === null ? null : BigInt(input.daily),
    fixed: input.fixed === null ? null : BigInt(input.fixed),
  };
  try {
    if (input.kind === "position") {
      const position = { ...data, mode: input.mode };
      const row = id ? await prisma.staffPosition.update({ where: { id }, data: position }) : await prisma.staffPosition.create({ data: position });
      return { ...row, ...rates(row) };
    }
    const employee = { ...data, positionId: input.positionId };
    const row = id ? await prisma.staffMember.update({ where: { id }, data: employee }) : await prisma.staffMember.create({ data: employee });
    return { ...row, ...rates(row) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw conflict("این سمت قبلاً تعریف شده است.");
      if (error.code === "P2003") throw badRequest("سمت انتخاب‌شده پیدا نشد.");
      if (error.code === "P2025") throw notFound("رکورد پیدا نشد.");
    }
    throw error;
  }
}
