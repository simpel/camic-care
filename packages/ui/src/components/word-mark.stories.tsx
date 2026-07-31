import type { Meta, StoryObj } from "@storybook/react-vite";
import { WordMark } from "./word-mark";

const meta = {
	title: "components/WordMark",
	component: WordMark,
	tags: ["autodocs"],
} satisfies Meta<typeof WordMark>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		children: "Camic Health",
	},
};
