import Link from "next/link";
import { Heart } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { ThemeFooterToggle } from "./theme-toggle";
import { CONTACT_EMAIL } from "@/lib/contact-email";
import { AppName } from "./app-name";

export function SiteFooter({ className }: { className?: string }) {
	return (
		<footer
			className={cn(
				"mx-auto flex w-full container-standard flex-col sm:flex-row items-center justify-between gap-4 py-6 text-sm text-muted-foreground border-t border-border/40 mt-12",
				className
			)}
		>
			<div className="flex items-center gap-6">
				<AppName />
				<Link href="/about" className="underline hover:text-foreground">
					About
				</Link>
				<Link href="/privacy" className="underline hover:text-foreground">
					Privacy
				</Link>
				<Link href="/tos" className="underline hover:text-foreground">
					Terms
				</Link>
				<Link href="/sign-in" className="underline hover:text-foreground">
					Sign in
				</Link>
				<span className="inline-flex items-center gap-x-1.5">
					Made with <Heart className="size-4 text-red-500 fill-red-500" /> by{" "}
					<a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">
						Joel Sandén
					</a>
				</span>
			</div>
			<ThemeFooterToggle />
		</footer>
	);
}
