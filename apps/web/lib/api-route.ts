import { NextResponse } from "next/server";
import type { z } from "zod";
import { checkAppAccess } from "@/lib/require-app-access";

type Refusal = { ok: false; response: NextResponse };

/** Who is calling, or the 401 to send back. */
export async function requireApiUser(): Promise<{ ok: true; userId: string } | Refusal> {
  const access = await checkAppAccess();
  return access.status === "ok"
    ? { ok: true, userId: access.session.user.id }
    : { ok: false, response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
}

/** The request body checked against `schema`, or the 400 to send back. */
export async function readJson<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<{ ok: true; body: z.infer<T> } | Refusal> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  return parsed.success
    ? { ok: true, body: parsed.data }
    : { ok: false, response: NextResponse.json({ error: "bad_request" }, { status: 400 }) };
}

export function notFoundResponse(): NextResponse {
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}
