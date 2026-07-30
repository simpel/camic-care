import type { Meta, StoryObj } from "@storybook/react-vite";
import { Heading } from "./heading";

const meta = {
	title: "components/Heading",
	component: Heading,
	tags: ["autodocs"],
} satisfies Meta<typeof Heading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sizes: Story = {
	render: () => (
		<div className="flex flex-col gap-3">
			<Heading size="h1">Heading h1</Heading>
			<Heading size="h2">Heading h2</Heading>
			<Heading size="h3">Heading h3</Heading>
			<Heading size="h4">Heading h4</Heading>
			<Heading size="h5">Heading h5</Heading>
			<Heading size="h6">Heading h6</Heading>
		</div>
	),
};

export const SemanticVsVisual: Story = {
	name: "Semantic tag ≠ visual size",
	render: () => (
		<Heading as="h4" size="h1">
			Appears as h1, is semantically h4
		</Heading>
	),
};
