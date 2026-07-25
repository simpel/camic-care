import { CHECKIN_TAGS, type CheckinTag } from "@repo/db/queries";

export type CheckinTagOption = { value: string; label: string };

// Human labels for CHECKIN_TAGS, in its order — kept here (a plain server
// module, not the "use server" checkin-actions.ts, which may only export
// async actions) so tag chips can't drift from the CheckinTag enum without
// also getting a label. Shared by /you (checkin-widget.tsx) and
// /you/checkin/[promptId] (checkin-detail-form.tsx) — passed down as a prop
// rather than imported directly by either client component, since
// @repo/db/queries constructs a PrismaClient at module load and can't be
// imported from a "use client" file.
export const CHECKIN_TAG_LABELS: Record<CheckinTag, string> = {
	sleep: "Sleep",
	social: "Social",
	work_stress: "Work stress",
	physical_symptoms: "Physical symptoms",
};

export const CHECKIN_TAG_OPTIONS: CheckinTagOption[] = CHECKIN_TAGS.map((tag) => ({
	value: tag,
	label: CHECKIN_TAG_LABELS[tag],
}));
