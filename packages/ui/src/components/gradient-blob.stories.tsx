import type { Meta, StoryObj } from "@storybook/react-vite";
import { GradientBlob } from "./gradient-blob";

const meta = {
	title: "components/GradientBlob",
	component: GradientBlob,
	tags: ["autodocs"],
	parameters: {
		layout: "fullscreen",
	},
} satisfies Meta<typeof GradientBlob>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		groupCount: 3,
	},
	render: (args) => (
		<div className="relative h-[400px] w-full bg-accent">
			<GradientBlob {...args} />
		</div>
	),
};

export const OnSurface: Story = {
	render: (args) => (
		<div className="relative h-[400px] w-full bg-surface">
			<GradientBlob {...args} />
		</div>
	),
};

export const ManyGroups: Story = {
	args: {
		groupCount: 6,
	},
	render: (args) => (
		<div className="relative h-[400px] w-full bg-accent">
			<GradientBlob {...args} />
		</div>
	),
};
