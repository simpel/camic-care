import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";

const meta = {
	title: "shadcn/Card",
	component: Card,
	tags: ["autodocs"],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<Card className="w-80">
			<CardHeader>
				<CardTitle>Cognitive reframing</CardTitle>
				<CardDescription>CBT · Thought patterns</CardDescription>
				<CardAction>
					<Button variant="ghost" size="sm">
						Save
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				<p className="text-sm text-muted-foreground">
					A technique for noticing and questioning unhelpful automatic thoughts.
				</p>
			</CardContent>
			<CardFooter>
				<Button size="sm">Start session</Button>
			</CardFooter>
		</Card>
	),
};

export const WithoutFooter: Story = {
	render: () => (
		<Card className="w-80">
			<CardHeader>
				<CardTitle>Check-in streak</CardTitle>
				<CardDescription>Last 7 days</CardDescription>
			</CardHeader>
			<CardContent>
				<p className="text-3xl font-semibold">5 days</p>
			</CardContent>
		</Card>
	),
};
