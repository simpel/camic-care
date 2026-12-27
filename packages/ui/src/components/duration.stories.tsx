import type { Meta, StoryObj } from "@storybook/react-vite";
import { Duration } from "./duration";

const meta = {
	title: "components/Duration",
	component: Duration,
	tags: ["autodocs"],
} satisfies Meta<typeof Duration>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: { minutes: 10 },
};
