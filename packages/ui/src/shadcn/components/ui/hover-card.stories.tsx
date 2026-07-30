import type { Meta, StoryObj } from "@storybook/react-vite";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

const meta = {
	title: "shadcn/HoverCard",
	component: HoverCard,
	tags: ["autodocs"],
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<HoverCard defaultOpen>
			<HoverCardTrigger className="text-sm underline underline-offset-4">
				Cognitive reframing
			</HoverCardTrigger>
			<HoverCardContent>
				<p className="text-sm">
					A CBT technique for noticing and questioning unhelpful automatic thoughts.
				</p>
			</HoverCardContent>
		</HoverCard>
	),
};
