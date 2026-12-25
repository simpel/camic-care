import { headers } from "next/headers";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getTechniqueImagesBySlug, listTechniquePractice } from "@repo/db/queries";
import { shortDate } from "@repo/ui/chat-cards";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { requireAppAccess } from "@/lib/require-app-access";
import { TechniqueMiniCard } from "@/src/features/techniques/technique-mini-card";

export const metadata: Metadata = privatePageMetadata({ title: "Techniques" });

const GRID = "grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4";

/** Every technique, starting with the ones this person is in the middle of or
 * has practiced before. */
export default async function TechniquesPage() {
	const h = await headers();
	const { user } = await requireAppAccess(h.get(PATHNAME_HEADER));
	const [techniques, images, practice] = await Promise.all([
		prisma.technique.findMany({
			include: { school: true, area: true },
			orderBy: { name: "asc" },
		}),
		getTechniqueImagesBySlug(),
		listTechniquePractice(user.id),
	]);

	const card = (technique: (typeof techniques)[number]) => {
		const { openSessionId, completed, lastPracticedAt } = practice.get(technique.slug) ?? {};
		const note = openSessionId
			? "Unfinished session"
			: completed
				? `${completed} ${completed === 1 ? "session" : "sessions"}, last ${shortDate(lastPracticedAt!.toISOString())}`
				: undefined;
		return (
			<TechniqueMiniCard
				key={technique.id}
				technique={technique}
				image={images.get(technique.slug)}
				href={`/techniques/${technique.slug}`}
				note={note}
			/>
		);
	};

	const unfinished = techniques.filter((t) => practice.get(t.slug)?.openSessionId);
	const practiced = techniques.filter((t) => {
		const entry = practice.get(t.slug);
		return entry && !entry.openSessionId && entry.completed > 0;
	});
	const areaNames = [...new Set(techniques.map((t) => t.area.name))].sort((a, b) =>
		a.localeCompare(b)
	);

	return (
		<div className="flex flex-col">
			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>Techniques</PageIntro.Title>
					<PageIntro.Description>
						Pick one and start a guided session. Your earlier sessions are on each technique&rsquo;s
						page.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col px-4 py-16">
				{unfinished.length > 0 && (
					<Section>
						<Section.Heading>Pick up where you left off</Section.Heading>
						<Section.Content className={GRID}>{unfinished.map(card)}</Section.Content>
					</Section>
				)}
				{practiced.length > 0 && (
					<Section>
						<Section.Heading>You&rsquo;ve practiced</Section.Heading>
						<Section.Content className={GRID}>{practiced.map(card)}</Section.Content>
					</Section>
				)}
				{areaNames.map((area) => (
					<Section key={area}>
						<Section.Heading>{area}</Section.Heading>
						<Section.Content className={GRID}>
							{techniques.filter((t) => t.area.name === area).map(card)}
						</Section.Content>
					</Section>
				))}
			</div>
		</div>
	);
}
