import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Section } from "./section";

const meta = {
	title: "components/Section",
	component: Section,
	tags: ["autodocs"],
} satisfies Meta<typeof Section>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	args: {
		children: <Section.Heading>Recent sessions</Section.Heading>,
	},
};

export const WithAction: Story = {
	args: {
		children: (
			<>
				<Section.Heading>Recent sessions</Section.Heading>
				<Section.Action>
					<Button variant="ghost">All sessions →</Button>
				</Section.Action>
			</>
		),
	},
};

export const WithIntro: Story = {
	args: {
		children: (
			<>
				<Section.Heading>Recent sessions</Section.Heading>
				<Section.Action>
					<Button variant="ghost">All sessions →</Button>
				</Section.Action>
				<Section.Intro>Trends compare against the prior 30-day period.</Section.Intro>
				<Section.Content>
					<p className="text-sm text-muted-foreground">
						No sessions yet — this is where recent activity would show up.
					</p>
				</Section.Content>
			</>
		),
	},
};
