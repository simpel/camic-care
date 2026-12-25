import { describe, expect, it } from "vitest";
import { currentVisit } from "./visit";

const now = new Date("2026-08-01T12:00:00Z");
const at = (minutesAgo: number, role = "user") => ({
	role,
	createdAt: new Date(now.getTime() - minutesAgo * 60_000),
});

describe("currentVisit", () => {
	it("keeps the stretch that is still going", () => {
		const messages = [at(300), at(50), at(25, "assistant"), at(5)];
		expect(currentVisit(messages, now)).toEqual(messages.slice(1));
	});

	it("is over after a long enough pause", () => {
		expect(currentVisit([at(45), at(31)], now)).toEqual([]);
	});

	it("needs something they said", () => {
		expect(currentVisit([at(5, "assistant")], now)).toEqual([]);
		expect(currentVisit([], now)).toEqual([]);
	});
});
