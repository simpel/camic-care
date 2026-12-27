import type { Meta, StoryObj } from "@storybook/react-vite";
import { useForm } from "react-hook-form";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "@repo/ui/shadcn/components/ui/button-group";
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import { Minus, Plus } from "lucide-react";

/**
 * Every form control the design system ships, on one canvas — a reference
 * page for what's available before reaching for a one-off input, not a
 * component of its own.
 */
function FormElementsOverview() {
	const form = useForm({ defaultValues: { displayName: "" } });

	return (
		<div className="flex max-w-md flex-col gap-8">
			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium text-muted-foreground">Text inputs</h3>
				<div className="flex flex-col gap-2">
					<Label htmlFor="fe-input">Label + Input</Label>
					<Input id="fe-input" placeholder="you@example.com" />
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor="fe-textarea">Textarea</Label>
					<Textarea id="fe-textarea" placeholder="Say more…" />
				</div>
			</section>

			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium text-muted-foreground">Select</h3>
				<Select defaultValue="cbt">
					<SelectTrigger className="w-48">
						<SelectValue placeholder="Select a school" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="cbt">CBT</SelectItem>
						<SelectItem value="act">ACT</SelectItem>
						<SelectItem value="dbt">DBT</SelectItem>
					</SelectContent>
				</Select>
			</section>

			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium text-muted-foreground">Checkbox</h3>
				<div className="flex items-center gap-2">
					<Checkbox id="fe-checkbox" defaultChecked />
					<Label htmlFor="fe-checkbox">Email me a weekly summary</Label>
				</div>
			</section>

			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium text-muted-foreground">Button group</h3>
				<div className="flex flex-wrap items-center gap-3">
					<ButtonGroup>
						<Button variant="outline" size="icon">
							<Minus />
						</Button>
						<ButtonGroupText>4</ButtonGroupText>
						<Button variant="outline" size="icon">
							<Plus />
						</Button>
					</ButtonGroup>
					<ButtonGroup>
						<Button variant="outline">Copy</Button>
						<ButtonGroupSeparator />
						<Button variant="outline">Paste</Button>
					</ButtonGroup>
				</div>
			</section>

			<section className="flex flex-col gap-3">
				<h3 className="text-sm font-medium text-muted-foreground">
					Composed with react-hook-form
				</h3>
				<Form {...form}>
					<form className="flex flex-col gap-4">
						<FormField
							control={form.control}
							name="displayName"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Display name</FormLabel>
									<FormControl>
										<Input placeholder="Your name" {...field} />
									</FormControl>
									<FormDescription>Shown on your profile.</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						<Button type="submit" className="self-start">
							Save
						</Button>
					</form>
				</Form>
			</section>
		</div>
	);
}

const meta = {
	title: "Overview/Form Elements",
	component: FormElementsOverview,
	tags: ["autodocs"],
} satisfies Meta<typeof FormElementsOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllControls: Story = {};
