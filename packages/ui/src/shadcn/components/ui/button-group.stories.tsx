import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDown, Copy, Minus, Plus } from "lucide-react";
import { Button } from "./button";
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "./button-group";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "./dropdown-menu";
import { Input } from "./input";

const meta = {
	title: "shadcn/ButtonGroup",
	component: ButtonGroup,
	tags: ["autodocs"],
} satisfies Meta<typeof ButtonGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<ButtonGroup>
			<Button variant="outline">Copy</Button>
			<Button variant="outline">Paste</Button>
			<Button variant="outline">Cut</Button>
		</ButtonGroup>
	),
};

export const WithSeparator: Story = {
	render: () => (
		<ButtonGroup>
			<Button variant="outline" size="icon">
				<Copy />
			</Button>
			<ButtonGroupSeparator />
			<Button variant="outline" size="icon">
				<ChevronDown />
			</Button>
		</ButtonGroup>
	),
};

export const Stepper: Story = {
	render: () => (
		<ButtonGroup>
			<Button variant="outline" size="icon">
				<Minus />
			</Button>
			<ButtonGroupText>4</ButtonGroupText>
			<Button variant="outline" size="icon">
				<Plus />
			</Button>
		</ButtonGroup>
	),
};

export const WithInputAndDropdown: Story = {
	render: () => (
		<ButtonGroup>
			<Input placeholder="Search…" />
			<DropdownMenu defaultOpen={false}>
				<DropdownMenuTrigger render={<Button variant="outline" />}>Filter</DropdownMenuTrigger>
				<DropdownMenuContent>
					<DropdownMenuItem>All</DropdownMenuItem>
					<DropdownMenuItem>Active</DropdownMenuItem>
					<DropdownMenuItem>Archived</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</ButtonGroup>
	),
};

export const Vertical: Story = {
	render: () => (
		<ButtonGroup orientation="vertical">
			<Button variant="outline">Top</Button>
			<Button variant="outline">Middle</Button>
			<Button variant="outline">Bottom</Button>
		</ButtonGroup>
	),
};
