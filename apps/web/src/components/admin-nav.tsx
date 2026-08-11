"use client";

import { SideNav } from "./side-nav";
import { ADMIN_NAV_SECTIONS } from "./header-nav-config";

export function AdminNav({ variant = "desktop" }: { variant?: "desktop" | "mobile" }) {
	return <SideNav sections={ADMIN_NAV_SECTIONS} ariaLabel="Admin" variant={variant} />;
}
