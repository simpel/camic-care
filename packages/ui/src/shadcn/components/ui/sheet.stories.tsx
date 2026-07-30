import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";

const meta = {
	title: "shadcn/Sheet",
	component: Sheet,
	tags: ["autodocs"],
} satisfies Meta<typeof Sheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Sheet defaultOpen>
			<SheetTrigger render={<Button variant="outline" />}>Open sheet</SheetTrigger>
			<SheetContent>
				<SheetHeader>
					<SheetTitle>Session details</SheetTitle>
					<SheetDescription>A quick look at this session.</SheetDescription>
				</SheetHeader>
				<SheetFooter>
					<Button>Continue session</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	),
};
