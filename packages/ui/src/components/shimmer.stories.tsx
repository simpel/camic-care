import type { Meta, StoryObj } from "@storybook/react-vite";
import { Shimmer } from "./shimmer";

const meta = {
	title: "components/Shimmer",
	component: Shimmer,
	tags: ["autodocs"],
} satisfies Meta<typeof Shimmer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		children: "Checking your sessions…",
	},
};
