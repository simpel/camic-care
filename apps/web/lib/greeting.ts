/** The line above the main chat's opening. */
export function greeting(hour: number, name: string | null): string {
	const words =
		hour < 5 || hour >= 22
			? "Hi"
			: hour < 12
				? "Good morning"
				: hour < 17
					? "Good afternoon"
					: "Good evening";
	return name ? `${words}, ${name}` : words;
}
