import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ButtonGroup } from "@repo/ui/shadcn/components/ui/button-group";

const ITEMS = [
	{ key: "profile", label: "Profile", href: "/profile" },
	{ key: "settings", label: "Settings", href: "/profile/settings" },
	{ key: "billing", label: "Billing", href: "/profile/billing" },
] as const;

/** Tab nav shared by /profile, /profile/settings, /profile/billing so those
 * three account pages are reachable from each other, not just via BackRow's
 * single "back to chat" link. Server component — `current` is passed by each
 * page rather than derived from `usePathname`. */
export function ProfileNav({ current }: { current: (typeof ITEMS)[number]["key"] }) {
	return (
		<ButtonGroup aria-label="Account">
			{ITEMS.map((item) => (
				<Button
					key={item.key}
					variant={item.key === current ? "default" : "outline"}
					size="sm"
					render={<Link href={item.href} />}
					nativeButton={false}
					aria-current={item.key === current ? "page" : undefined}
				>
					{item.label}
				</Button>
			))}
		</ButtonGroup>
	);
}
