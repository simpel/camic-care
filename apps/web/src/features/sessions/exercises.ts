import type { ComponentType } from "react";
import {
	BreathingPacer,
	Grounding54321Board,
	SudsDistressThermometer,
	ThoughtRecordMatrix,
	type ExerciseCardProps,
} from "@repo/ui/exercises";

/** The interactive exercises a session can put on screen, by catalogue slug. */
export const EXERCISES: Record<
	string,
	// Each component types its own data; the session only passes it through.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	{ name: string; Component: ComponentType<ExerciseCardProps<any>> }
> = {
	"thought-record-matrix": { name: "Thought record", Component: ThoughtRecordMatrix },
	"grounding-54321-board": { name: "5-4-3-2-1 grounding", Component: Grounding54321Board },
	"breathing-pacer": { name: "Breathing pacer", Component: BreathingPacer },
	"suds-distress-thermometer": { name: "Distress thermometer", Component: SudsDistressThermometer },
};
