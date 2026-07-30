import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./skeleton";

const meta = {
	title: "shadcn/Skeleton",
	component: Skeleton,
	tags: ["autodocs"],
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CardPlaceholder: Story = {
	render: () => (
		<div className="flex w-64 flex-col gap-3">
			<Skeleton className="h-32 w-full" />
			<Skeleton className="h-4 w-3/4" />
			<Skeleton className="h-4 w-1/2" />
		</div>
	),
};

export const AvatarPlaceholder: Story = {
	render: () => (
		<div className="flex items-center gap-3">
			<Skeleton className="size-10 rounded-full" />
			<div className="flex flex-col gap-2">
				<Skeleton className="h-3 w-32" />
				<Skeleton className="h-3 w-20" />
			</div>
		</div>
	),
};
