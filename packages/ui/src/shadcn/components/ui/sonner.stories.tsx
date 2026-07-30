import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";
import { Button } from "./button";
import { Toaster } from "./sonner";

const meta = {
	title: "shadcn/Toaster",
	component: Toaster,
	tags: ["autodocs"],
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<div className="flex gap-3">
			<Button variant="outline" onClick={() => toast.success("Saved")}>
				Trigger success
			</Button>
			<Button variant="outline" onClick={() => toast.error("Failed to save")}>
				Trigger error
			</Button>
			<Toaster />
		</div>
	),
};
