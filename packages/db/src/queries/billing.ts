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

	let currentBalance = initialTx ? initialTx.milliBalanceAfter / 1000 : 0;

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
		txByDay.set(dayStr, tx.milliBalanceAfter / 1000);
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
