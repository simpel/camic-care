import type { Meta, StoryObj } from "@storybook/react-vite";
import { useForm } from "react-hook-form";
import { Button } from "./button";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "./form";
import { Input } from "./input";

const meta = {
	title: "shadcn/Form",
	component: Form,
	tags: ["autodocs"],
} satisfies Meta<typeof Form>;

export default meta;
// Untyped StoryObj: every story here supplies its own `render` and no args,
// so there are no required `component` props to satisfy.
type Story = StoryObj;

function FormDemo() {
	const form = useForm({ defaultValues: { name: "" } });
	return (
		<Form {...form}>
			<form className="flex w-72 flex-col gap-4">
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Name</FormLabel>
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
	);
}

export const Default: Story = {
	render: () => <FormDemo />,
};
