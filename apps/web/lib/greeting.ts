const GREETINGS_BY_PERIOD: Record<"night" | "morning" | "afternoon" | "evening", string[]> = {
	night: [
		"Hi there, night owl",
		"Burning the midnight oil?",
		"Still up? Let's make it count",
		"Quiet hours, clear mind",
	],
	morning: [
		"Good morning!",
		"Rise and shine",
		"Morning! Ready for today?",
		"Fresh start, good morning",
	],
	afternoon: [
		"Good afternoon!",
		"Hope your day's going well",
		"Afternoon check-in",
		"Halfway through the day",
	],
	evening: [
		"Good evening!",
		"Winding down?",
		"Evening! How was today?",
		"Time to reflect",
	],
};

function periodForHour(hour: number): keyof typeof GREETINGS_BY_PERIOD {
	if (hour < 5) return "night";
	if (hour < 12) return "morning";
	if (hour < 17) return "afternoon";
	if (hour < 22) return "evening";
	return "night";
}

export function greetingForHour(hour: number): string {
	const options = GREETINGS_BY_PERIOD[periodForHour(hour)];
	return options[Math.floor(Math.random() * options.length)]!;
}
