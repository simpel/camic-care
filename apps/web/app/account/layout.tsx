import type { Metadata } from "next";
import { AccountNav } from "@/src/components/account-nav";
import { privatePageMetadata } from "@/lib/metadata";

export const metadata: Metadata = privatePageMetadata({ title: "Account" });

export default function AccountLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="mx-auto w-full container-standard lg:grid lg:grid-cols-[240px_minmax(0,1fr)_240px] gap-8 px-4 pb-16 pt-20">
			<aside className="hidden lg:block w-full sticky top-24 self-start">
				<AccountNav variant="desktop" />
			</aside>

			<aside className="block lg:hidden w-full mb-8">
				<AccountNav variant="mobile" />
			</aside>

			<main className="mx-auto flex w-full container-narrow flex-col gap-6">
				{children}
			</main>

			{/* Empty right column to balance the grid and keep the center column perfectly centered */}
			<div className="hidden lg:block" />
		</div>
	);
}
