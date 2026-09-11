"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquareShare } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/shadcn/components/ui/button";
import { Sheet, SheetContent } from "@repo/ui/shadcn/components/ui/sheet";
import { AuthGateContent } from "@/src/features/auth/gate-content";

type ButtonVariantProps = NonNullable<Parameters<typeof buttonVariants>[0]>;

export function StartSessionTrigger({
	techniqueSlug,
	loggedIn,
	label = "Try exercise",
	icon = <MessageSquareShare />,
	size = "default",
	variant = "default",
	className,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
	label?: string;
	icon?: ReactNode;
	size?: ButtonVariantProps["size"];
	variant?: ButtonVariantProps["variant"];
	className?: string;
}) {
	const pathname = usePathname();
	const router = useRouter();
	const [gateOpen, setGateOpen] = useState(false);

	if (!loggedIn) {
		return (
			<>
				<Button type="button" size={size} variant={variant} className={className} onClick={() => setGateOpen(true)}>
					{label}
					{icon}
				</Button>
				<Sheet open={gateOpen} onOpenChange={setGateOpen} disablePointerDismissal>
					<SheetContent side="right" className="w-[95%] gap-0 overflow-y-auto p-0 sm:max-w-prose">
						<AuthGateContent open={gateOpen} loginRedirectTo={pathname} />
					</SheetContent>
				</Sheet>
			</>
		);
	}

	function start() {
		router.push(`/you?skill=${encodeURIComponent(techniqueSlug)}`);
	}

	return (
		<Button type="button" size={size} variant={variant} className={className} onClick={start}>
			{label}
			{icon}
		</Button>
	);
}
