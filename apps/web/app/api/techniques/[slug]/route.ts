import { prisma } from "@repo/db";

/**
 * Fetch technique data for prefilling the homepage composer (#121).
 * Used when navigating from a technique detail page to the chat entry point.
 */
export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ slug: string }> }
) {
	const { slug } = await params;

	const technique = await prisma.technique.findUnique({
		where: { slug },
		select: { name: true },
	});

	if (!technique) {
		return Response.json({ error: "Technique not found" }, { status: 404 });
	}

	return Response.json(technique);
}
