"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { useStartSession } from "@/src/features/sessions/use-start-session";

/** Starts a session from a technique's page and opens it on its own page. */
export function StartSessionButton({
	techniqueSlug,
	inviteId,
	label,
	note,
	variant = "default",
	fresh,
}: {
	techniqueSlug: string;
	inviteId?: string;
	label: string;
	note?: string;
	variant?: "default" | "outline";
	/** Leave the unfinished session behind and begin again. */
	fresh?: boolean;
}) {
	const router = useRouter();
	const { start, starting } = useStartSession(({ id }) => router.push(`/sessions/${id}`));

	return (
		<div className="flex flex-col gap-1">
			<Button
				type="button"
				size="lg"
				variant={variant}
				disabled={starting !== null}
				onClick={() => void start({ techniqueSlug, origin: "technique_page", inviteId, fresh })}
			>
				{starting && <Loader2 className="animate-spin" />}
				{label}
			</Button>
			{note && <span className="text-center text-xs text-muted-foreground">{note}</span>}
		</div>
	);
}
