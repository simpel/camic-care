import type { Meta, StoryObj } from "@storybook/react-vite";
import { Menu } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { WordMark } from "./word-mark";
import { SiteHeader } from "./site-header";

const meta = {
  title: "components/SiteHeader",
  component: SiteHeader,
  tags: ["autodocs"],
} satisfies Meta<typeof SiteHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <SiteHeader>
      <SiteHeader.Brand>
        <WordMark>Camic Health</WordMark>
      </SiteHeader.Brand>
      <SiteHeader.Content>
        <SiteHeader.Breadcrumb>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/">Home</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Dashboard</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </SiteHeader.Breadcrumb>
        <SiteHeader.Menu>
          <SiteHeader.MenuItem>Sessions</SiteHeader.MenuItem>
          <SiteHeader.MenuItem>Check-ins</SiteHeader.MenuItem>
        </SiteHeader.Menu>
      </SiteHeader.Content>
      <SiteHeader.MenuTrigger>
        <Button variant="ghost" size="icon" aria-label="Menu">
          <Menu />
        </Button>
      </SiteHeader.MenuTrigger>
    </SiteHeader>
  ),
};
