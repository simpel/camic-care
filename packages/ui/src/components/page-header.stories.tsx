import type { Meta, StoryObj } from "@storybook/react-vite";
import { WordMark } from "./word-mark";
import { PageHeader } from "./page-header";

const meta = {
	title: "components/PageHeader",
	component: PageHeader,
	tags: ["autodocs"],
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<PageHeader>
			<PageHeader.Breadcrumb>
				<PageHeader.Brand>
					<WordMark className="text-accent-foreground">Camic Health</WordMark>
				</PageHeader.Brand>
			</PageHeader.Breadcrumb>
			<PageHeader.Body>
				<PageHeader.Main>
					<PageHeader.Eyebrow>You</PageHeader.Eyebrow>
					<PageHeader.Title>Good afternoon</PageHeader.Title>
					<PageHeader.Description>
						Here&rsquo;s how you&rsquo;ve been feeling lately, and what to do next.
					</PageHeader.Description>
				</PageHeader.Main>
			</PageHeader.Body>
		</PageHeader>
	),
};
