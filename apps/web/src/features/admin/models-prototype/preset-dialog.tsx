"use client";

// PROTOTYPE — one Dialog + shadcn Form for both "New preset" and "Edit
// preset", per the repo's mandatory Form convention (react-hook-form +
// zodResolver, schema in its own module — see ./schema.ts).

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Switch } from "@repo/ui/shadcn/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/shadcn/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { presetSchema, type PresetFormValues } from "./schema";
import { LANGUAGE_MODELS, type MockPreset } from "./mock-data";

export function PresetDialog({
  preset,
  onSave,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: {
  preset?: MockPreset;
  onSave: (p: MockPreset) => void;
  /** Omit when opened externally (e.g. from a row's dropdown menu item) — pass `open`/`onOpenChange` instead. */
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = setControlledOpen ?? setUncontrolledOpen;

  const form = useForm<PresetFormValues>({
    resolver: zodResolver(presetSchema),
    defaultValues: {
      name: preset?.name ?? "",
      gatewayModelId: preset?.gatewayModelId ?? LANGUAGE_MODELS[0]!.id,
      marginPercent: preset?.marginPercent ?? 100,
      isDefault: preset?.isDefault ?? false,
    },
  });

  // Re-baseline when a different row's edit dialog opens.
  useEffect(() => {
    if (open) {
      form.reset({
        name: preset?.name ?? "",
        gatewayModelId: preset?.gatewayModelId ?? LANGUAGE_MODELS[0]!.id,
        marginPercent: preset?.marginPercent ?? 100,
        isDefault: preset?.isDefault ?? false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onSubmit(values: PresetFormValues) {
    onSave({ id: preset?.id ?? `preset-${Date.now()}`, ...values });
    toast.success(`Saved preset "${values.name}"`);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{preset ? "Edit preset" : "New preset"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Budget extraction" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="gatewayModelId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Model</FormLabel>
                  <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {LANGUAGE_MODELS.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name} ({m.provider})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="marginPercent"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Margin %</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      value={field.value}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    Charged = cost × (1 + margin/100). Any value works, including negative.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isDefault"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                  <div>
                    <FormLabel>Default preset</FormLabel>
                    <FormDescription>Fallback for any feature with no assignment.</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
