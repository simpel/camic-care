import { z } from "zod";
import { inviteEmail, listInviteCodes } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";

const bodySchema = z.object({
  emails: z.array(z.string().trim().email()).min(1).max(200),
  label: z.string().trim().min(1).max(200).optional(),
  expiresAt: z.string().datetime().optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    const codes = await listInviteCodes();
    return Response.json({ codes });
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") {
      return Response.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Error listing invite codes:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireAdmin();
    const body = bodySchema.parse(await req.json());

    const invites = await Promise.all(
      body.emails.map((email) =>
        inviteEmail(email, {
          label: body.label ?? null,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
          createdByUserId: session.user.id,
        }),
      ),
    );

    return Response.json({ success: true, invites });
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
