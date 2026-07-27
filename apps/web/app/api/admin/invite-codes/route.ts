import { z } from "zod";
import { createInviteCodes } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

const bodySchema = z.object({
  count: z.number().int().min(1).max(200),
  maxUses: z.number().int().min(1).max(1000).optional(),
  label: z.string().trim().min(1).max(200).optional(),
  expiresAt: z.string().datetime().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireAdmin();
    const body = bodySchema.parse(await req.json());

    const codes = await createInviteCodes({
      count: body.count,
      maxUses: body.maxUses,
      label: body.label ?? null,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      createdByUserId: session.user.id,
    });

    return Response.json({ success: true, codes });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    if (error instanceof z.ZodError) {
      return Response.json(
        { error: error.issues[0]?.message ?? "Invalid request" },
        { status: 400 },
      );
    }
    console.error("Error creating invite codes:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
