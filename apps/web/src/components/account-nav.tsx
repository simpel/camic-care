"use client";

import { SideNav } from "./side-nav";
import { ACCOUNT_NAV_SECTIONS } from "./header-nav-config";

export function AccountNav({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
	return <SideNav sections={ACCOUNT_NAV_SECTIONS} ariaLabel="Account" variant={variant} />;
}
