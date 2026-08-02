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

export const WithAside: Story = {
  render: () => (
    <PageIntro>
      <PageIntro.Main>
        <PageIntro.Eyebrow>Trauma &amp; Grounding</PageIntro.Eyebrow>
        <PageIntro.Title>5-4-3-2-1 Grounding</PageIntro.Title>
        <PageIntro.Description>
          Come back to the room, one sense at a time.
        </PageIntro.Description>
      </PageIntro.Main>
      <PageIntro.Aside>
        <ul className="flex flex-col gap-3">
          <li className="text-lg text-muted-foreground italic">
            &ldquo;My chest feels tight&rdquo;
          </li>
          <li className="text-lg text-muted-foreground italic">
            &ldquo;I can&rsquo;t stop replaying it&rdquo;
          </li>
        </ul>
      </PageIntro.Aside>
    </PageIntro>
  ),
};
