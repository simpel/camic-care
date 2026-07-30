import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "./popover";

const meta = {
	title: "shadcn/Popover",
	component: Popover,
	tags: ["autodocs"],
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Popover defaultOpen>
			<PopoverTrigger render={<Button variant="outline" />}>Open popover</PopoverTrigger>
			<PopoverContent>
				<PopoverHeader>
					<PopoverTitle>Quick note</PopoverTitle>
					<PopoverDescription>Add a short note to this session.</PopoverDescription>
				</PopoverHeader>
			</PopoverContent>
		</Popover>
	),
};
