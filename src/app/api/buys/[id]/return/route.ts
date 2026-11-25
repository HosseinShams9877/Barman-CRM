import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireSession, SESSION_COOKIE } from "@core/auth";
import { errorToResponse } from "@core/errors";
import { requirePermission, shouldHideMoney } from "@core/permissions";
import { parseOrFail, faErrorMap } from "@core/validation";
import {
  buyIdParamSchema,
  returnBuySchema,
  returnBuyToManagement,
} from "@modules/purchasing";

type ReturnRouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: ReturnRouteContext): Promise<Response> {
  try {
    const store = await cookies();
    const session = await requireSession(store.get(SESSION_COOKIE)?.value);
    requirePermission(session, "finance.approve");
    const { id } = parseOrFail(buyIdParamSchema, await ctx.params, faErrorMap);
    const text = await req.text();
    const input = parseOrFail(returnBuySchema, text.length > 0 ? JSON.parse(text) : {}, faErrorMap);
    const buy = await returnBuyToManagement(
      id,
      input,
      { userId: session.userId, roles: session.roles },
      shouldHideMoney(session),
    );
    return NextResponse.json(buy);
  } catch (error) {
    return errorToResponse(error);
  }
}
