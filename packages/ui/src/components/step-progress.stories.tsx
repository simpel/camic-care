import type { Meta, StoryObj } from "@storybook/react-vite";
import { StepProgress } from "./step-progress";

const meta = {
	title: "components/StepProgress",
	component: StepProgress,
	tags: ["autodocs"],
	args: { className: "w-80" },
} satisfies Meta<typeof StepProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeSteps: Story = {
	args: {
		title: "The slammed door",
		steps: ["What happened", "Another angle", "One small step"],
		current: 0,
	},
};

export const TenSteps: Story = {
	args: {
		title: "Phone at midnight",
		steps: [
			"What happened",
			"What you felt",
			"The thought in your head",
			"What makes it feel true",
			"What doesn’t fit",
			"What she may have needed",
			"Another angle",
			"How it feels now",
			"One small step",
			"When you’ll do it",
		],
		current: 4,
	},
};

export const ManySteps: Story = {
	args: {
		title: "A long programme",
		steps: Array.from({ length: 24 }, (_, index) => `Part ${index + 1}`),
		current: 8,
	},
};
