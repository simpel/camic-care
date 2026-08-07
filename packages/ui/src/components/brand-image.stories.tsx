import type { Meta, StoryObj } from "@storybook/react-vite";
import { BrandImage } from "./brand-image";

const meta: Meta<typeof BrandImage> = {
	title: "components/BrandImage",
	component: BrandImage,
	tags: ["autodocs"],
	decorators: [
		(Story) => (
			<div style={{ width: 64, height: 64 }}>
				<Story />
			</div>
		),
	],
} satisfies Meta<typeof BrandImage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
