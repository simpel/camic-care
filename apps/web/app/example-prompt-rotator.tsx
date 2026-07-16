"use client";

import { useEffect, useState } from "react";

const TYPE_MS = 35;
const HOLD_MS = 1800;
const DELETE_MS = 20;

export function ExamplePromptRotator({ prompts }: { prompts: string[] }) {
	const [index, setIndex] = useState(0);
	const [text, setText] = useState("");
	const [phase, setPhase] = useState<"typing" | "holding" | "deleting">("typing");

	useEffect(() => {
		const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const current = prompts[index] ?? "";

		if (reduceMotion) {
			setText(current);
			const timeout = setTimeout(() => {
				setIndex((current) => (current + 1) % prompts.length);
			}, HOLD_MS * 2);
			return () => clearTimeout(timeout);
		}

		if (phase === "typing") {
			if (text.length < current.length) {
				const timeout = setTimeout(() => setText(current.slice(0, text.length + 1)), TYPE_MS);
				return () => clearTimeout(timeout);
			}
			const timeout = setTimeout(() => setPhase("holding"), HOLD_MS);
			return () => clearTimeout(timeout);
		}

		if (phase === "holding") {
			const timeout = setTimeout(() => setPhase("deleting"), HOLD_MS);
			return () => clearTimeout(timeout);
		}

		if (text.length > 0) {
			const timeout = setTimeout(() => setText(text.slice(0, -1)), DELETE_MS);
			return () => clearTimeout(timeout);
		}
		setIndex((current) => (current + 1) % prompts.length);
		setPhase("typing");
	}, [text, phase, index, prompts]);

	return (
		<p className="min-h-[1.5em] text-base text-foreground sm:text-lg">
			{text}
			<span aria-hidden className="ml-0.5 inline-block w-[2px] animate-pulse bg-accent align-middle motion-reduce:animate-none" style={{ height: "1em" }} />
		</p>
	);
}
