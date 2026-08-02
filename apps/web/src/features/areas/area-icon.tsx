import { HeartHandshake, type LucideIcon } from "lucide-react";
import * as icons from "lucide-react";

/**
 * Areas store their icon as a lucide-react export name (schema.prisma's
 * Area.icon, seeded in prisma/seed/schools-and-areas.ts). Falls back to a
 * generic icon rather than rendering nothing if the name doesn't resolve —
 * seed data is the only source of these strings, but a future rename
 * shouldn't blank the page.
 */
export function AreaIcon({
	name,
	className,
}: {
	name: string | null;
	className?: string;
}) {
	const Icon = (name && (icons as unknown as Record<string, LucideIcon>)[name]) || HeartHandshake;
	return <Icon className={className} aria-hidden="true" />;
}
