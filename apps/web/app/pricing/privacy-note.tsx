import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { PAID_PLAN_NAME } from "@/lib/pricing";

/**
 * Honest positioning note shown under the plan comparison. Mirrors the tone
 * of the disclaimer on every /learn article (app/learn/disclaimer.tsx) —
 * duplicated rather than imported since app/learn is out of scope here, but
 * intentionally consistent: this is reflection tooling built on top of what
 * you've already shared, not a clinical read on you.
 */
export function PrivacyNote() {
	return (
		<div className="flex gap-4 border-2 border-border bg-secondary p-5 shadow-sm sm:p-6">
			<HeartHandshake
				className="mt-0.5 size-5 shrink-0 text-accent-foreground"
				aria-hidden
			/>
			<p className="text-sm leading-relaxed text-muted-foreground text-balance">
				Both plans are reflection tooling, not clinical assessment or
				diagnosis. {PAID_PLAN_NAME} surfaces patterns in what you&rsquo;ve
				already shared &mdash; it doesn&rsquo;t evaluate, diagnose, or treat
				anything. See{" "}
				<Link href="/learn" className="underline hover:text-foreground">
					how the insights actually work
				</Link>{" "}
				for the full picture, including what they can&rsquo;t tell you.
			</p>
		</div>
	);
}
