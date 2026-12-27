import { prisma } from "../index";

export type DailyCreditBalance = {
	date: string;
	balance: number;
};

export async function getDailyCreditBalance(profileId: string, days: number = 30): Promise<DailyCreditBalance[]> {
	const endDate = new Date();
	const startDate = new Date();
	startDate.setDate(startDate.getDate() - (days - 1));
	startDate.setHours(0, 0, 0, 0);

	// Get the last transaction before the window to know the starting balance
	const initialTx = await prisma.creditTransaction.findFirst({
		where: {
			profileId,
			createdAt: { lt: startDate },
		},
		orderBy: { createdAt: "desc" },
	});

	// Clamped at zero — `BillingAccount`'s raw millicredit balance can go
	// negative (the call that empties it is let through rather than refused,
	// see `@repo/billing`'s `reserveCredits` doc comment), but this chart is
	// user-facing and every other display of a user's balance floors a
	// negative number to "0 credits" rather than showing it as negative.
	let currentBalance = initialTx ? Math.max(0, initialTx.milliBalanceAfter / 1000) : 0;

	const transactions = await prisma.creditTransaction.findMany({
		where: {
			profileId,
			createdAt: { gte: startDate, lte: endDate },
		},
		orderBy: { createdAt: "asc" },
	});

	const txByDay = new Map<string, number>();
	for (const tx of transactions) {
		const dayStr = tx.createdAt.toISOString().split("T")[0]!;
		txByDay.set(dayStr, Math.max(0, tx.milliBalanceAfter / 1000));
	}

	const result: DailyCreditBalance[] = [];
	const current = new Date(startDate);
	for (let i = 0; i < days; i++) {
		const dayStr = current.toISOString().split("T")[0]!;
		if (txByDay.has(dayStr)) {
			currentBalance = txByDay.get(dayStr)!;
		}
		result.push({
			date: dayStr,
			balance: currentBalance,
		});
		current.setDate(current.getDate() + 1);
	}

	return result;
}
