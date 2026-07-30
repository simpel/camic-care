import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";

const meta = {
	title: "components/ConfirmDialog",
	component: ConfirmDialog,
	tags: ["autodocs"],
} satisfies Meta<typeof ConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		trigger: <Button variant="destructive">Delete session</Button>,
		title: "Delete this session?",
		description: "This can't be undone.",
		onConfirm: () => {},
	},
};
