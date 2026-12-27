import type { Meta, StoryObj } from "@storybook/react-vite";
import { PageIntro } from "./page-intro";

const meta = {
  title: "components/PageIntro",
  component: PageIntro,
  tags: ["autodocs"],
} satisfies Meta<typeof PageIntro>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <PageIntro>
      <PageIntro.Main>
        <PageIntro.Eyebrow>You</PageIntro.Eyebrow>
        <PageIntro.Title>Good afternoon</PageIntro.Title>
        <PageIntro.Description>
          Here&rsquo;s how you&rsquo;ve been feeling lately, and what to do
          next.
        </PageIntro.Description>
      </PageIntro.Main>
    </PageIntro>
  ),
};
