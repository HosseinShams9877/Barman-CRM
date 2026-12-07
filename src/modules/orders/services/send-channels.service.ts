import { prisma } from "@core/database/client";

export async function readSendChannels() {
  const row = await prisma.list.findUnique({ where: { key: "channels" }, select: { items: true } });
  return Array.isArray(row?.items) ? row.items.filter((item): item is string => typeof item === "string" && !!item)
    : ["پیامک (لینک PDF)", "ایمیل", "واتساپ", "بله", "تلگرام", "حضوری"];
}
