import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import { Textarea } from "./textarea";

const meta = {
	title: "shadcn/Textarea",
	component: Textarea,
	tags: ["autodocs"],
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<div className="flex w-80 flex-col gap-1.5">
			<Label htmlFor="note">Note</Label>
			<Textarea id="note" placeholder="Anything you want to add? (optional)" />
		</div>
	),
};

export const WithContent: Story = {
	args: {
		defaultValue:
			"Felt a bit anxious before the meeting but it went better than expected.",
	},
};

export const Disabled: Story = {
	args: {
		placeholder: "Disabled",
		disabled: true,
	},
};
