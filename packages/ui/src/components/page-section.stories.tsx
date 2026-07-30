import type { Meta, StoryObj } from "@storybook/react-vite";
import { PageSection, PageSectionProvider } from "./page-section";

const meta = {
	title: "components/PageSection",
	component: PageSection,
	tags: ["autodocs"],
} satisfies Meta<typeof PageSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	render: () => (
		<PageSectionProvider>
			<PageSection id="overview">
				<PageSection.Header>
					<PageSection.Title>Overview</PageSection.Title>
					<PageSection.Actions>
						<PageSection.Actions.Item>Export</PageSection.Actions.Item>
					</PageSection.Actions>
				</PageSection.Header>
				<PageSection.Description>A summary of this period.</PageSection.Description>
				<PageSection.Content>
					<p className="text-sm text-muted-foreground">Section content goes here.</p>
				</PageSection.Content>
			</PageSection>
		</PageSectionProvider>
	),
};
