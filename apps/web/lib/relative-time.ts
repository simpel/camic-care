export function relativeTime(date: Date): string {
	const seconds = Math.round((date.getTime() - Date.now()) / 1000);
	const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
	const divisions: [number, Intl.RelativeTimeFormatUnit][] = [
		[60, "seconds"],
		[60, "minutes"],
		[24, "hours"],
		[7, "days"],
		[4.34524, "weeks"],
		[12, "months"],
		[Number.POSITIVE_INFINITY, "years"],
	];

	let duration = seconds;
	for (const [amount, unit] of divisions) {
		if (Math.abs(duration) < amount) {
			return rtf.format(Math.round(duration), unit);
		}
		duration /= amount;
	}
	return rtf.format(Math.round(duration), "years");
}
