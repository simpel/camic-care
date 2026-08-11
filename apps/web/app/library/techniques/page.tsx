import { prisma } from "@repo/db";
import Link from "next/link";
import type { Metadata } from "next";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { publicPageMetadata } from "@/lib/metadata";
import { getTechniqueImagesBySlug } from "@repo/db/queries";
import { TechniqueMiniCard } from "@/src/features/techniques/technique-mini-card";

export const metadata: Metadata = publicPageMetadata({
	title: "Techniques",
	description:
		"Browse every therapeutic technique in Camic Health's library — evidence-based methods from CBT, ACT, DBT and beyond, each with when it helps most.",
	path: "/library/techniques",
});

export default async function TechniquesPage() {
	const [techniques, imagesBySlug] = await Promise.all([
		prisma.technique.findMany({
			include: { school: true, area: true },
			orderBy: { name: "asc" },
		}),
		getTechniqueImagesBySlug(),
	]);

	const areas = new Map<string, { name: string; techniques: typeof techniques }>();
	for (const technique of techniques) {
		const area = areas.get(technique.area.id);
		if (area) {
			area.techniques.push(technique);
		} else {
			areas.set(technique.area.id, {
				name: technique.area.name,
				techniques: [technique],
			});
		}
	}
	const areaGroups = [...areas.values()].sort((a, b) =>
		a.name.localeCompare(b.name),
	);

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Home
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/library" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Library
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbPage className="text-accent-foreground">
								Techniques
							</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>A technique for every moment</PageIntro.Title>
					<PageIntro.Description>
						{techniques.length}{" "}evidence-based techniques from CBT, ACT, DBT
						and beyond, organized by the area of life they help with most
						&mdash; each one guides a real conversation, not just a worksheet.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col px-4 py-16">
				{areaGroups.map((area) => (
					<Section key={area.name}>
						<Section.Heading>{area.name}</Section.Heading>
						<Section.Content className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
							{area.techniques.map((technique) => (
								<TechniqueMiniCard
									key={technique.id}
									technique={technique}
									image={imagesBySlug.get(technique.slug)}
								/>
							))}
						</Section.Content>
					</Section>
				))}
			</div>
		</div>
	);
}
