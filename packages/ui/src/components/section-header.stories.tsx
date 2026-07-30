import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { SectionHeader } from "./section-header";

const meta = {
	title: "components/SectionHeader",
	component: SectionHeader,
	tags: ["autodocs"],
} satisfies Meta<typeof SectionHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		children: "Recent sessions",
	},
};

export const WithActions: Story = {
	args: {
		children: "Recent sessions",
		actions: <Button variant="ghost">All sessions →</Button>,
	},
};
