"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const SYNC_CATALOG_TOAST = "sync-catalog";

/**
 * Full Stripe -> `PriceTier`/`CreditPack` resync, for recovering a catalog
 * that's empty or stale (a database reset, or prices that changed while the
 * webhook endpoint was down) — see `syncAllPriceTiers`/`syncAllCreditPacks`'s
 * doc comments (`packages/billing/src/catalog-sync.ts`). Steady-state sync
 * stays webhook-driven; this button is the manual recovery path for both
 * tables (they ride the same `price.*`/`product.*` events).
 */
export function SyncCatalogButton() {
	const router = useRouter();
	const [syncing, setSyncing] = useState(false);

	async function handleSync() {
		setSyncing(true);
		toast.loading("Syncing catalog from Stripe…", { id: SYNC_CATALOG_TOAST });
		try {
			const response = await fetch("/api/admin/billing/sync-catalog", { method: "POST" });
			if (!response.ok) throw new Error("Failed to sync catalog");
			const summary: { productsScanned: number; activeTiers: number; activeCreditPacks: number } =
				await response.json();
			toast.success(
				`Synced ${summary.productsScanned} product${summary.productsScanned === 1 ? "" : "s"} — ${summary.activeTiers} active tier${summary.activeTiers === 1 ? "" : "s"}, ${summary.activeCreditPacks} active credit pack${summary.activeCreditPacks === 1 ? "" : "s"}`,
				{ id: SYNC_CATALOG_TOAST },
			);
			router.refresh();
		} catch {
			toast.error("Failed to sync catalog", { id: SYNC_CATALOG_TOAST });
		} finally {
			setSyncing(false);
		}
	}

	return (
		<Button size="sm" onClick={handleSync} disabled={syncing}>
			{syncing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <RefreshCw className="mr-1.5 size-4" />}
			Resync catalog
		</Button>
	);
}
