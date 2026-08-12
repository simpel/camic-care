"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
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
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@repo/ui/shadcn/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/shadcn/components/ui/popover";
import { Check } from "lucide-react";
import { presetSchema, type PresetFormValues } from "./schema";
import type { LanguageModelOption, PresetRow } from "./types";

const PRESET_SAVE_TOAST = "preset-save";

/** One Dialog + shadcn Form for both "New preset" and "Edit preset" (issue
 * #164) — `preset` present means edit (PATCH), absent means create (POST).
 * `trigger` is for the standalone "New preset" button; a row's "Edit"
 * dropdown item instead opens this via the controlled `open`/`onOpenChange`
 * pair, no trigger of its own. */
export function PresetDialog({
  preset,
  languageModels,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: {
  preset?: PresetRow;
  languageModels: LanguageModelOption[];
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = setControlledOpen ?? setUncontrolledOpen;
  const [saving, setSaving] = useState(false);

  const defaultValues: PresetFormValues = {
    name: preset?.name ?? "",
    gatewayModelId: preset?.gatewayModelId ?? languageModels[0]?.id ?? "",
    marginPercent: preset?.marginPercent ?? 100,
    isDefault: preset?.isDefault ?? false,
  };

  const form = useForm<PresetFormValues>({
    resolver: zodResolver(presetSchema),
    defaultValues,
  });

  // Re-baseline when a different row's edit dialog opens, or "New preset" is
  // reopened after a previous save.
  useEffect(() => {
    if (open) form.reset(defaultValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function onSubmit(values: PresetFormValues) {
    setSaving(true);
    toast.loading(preset ? "Saving preset…" : "Creating preset…", { id: PRESET_SAVE_TOAST });
    try {
      const response = await fetch(
        preset ? `/api/admin/models/presets/${preset.id}` : "/api/admin/models/presets",
        {
          method: preset ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        },
      );
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Failed to save preset");
      }
      toast.success(`Saved preset "${values.name}"`, { id: PRESET_SAVE_TOAST });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save preset", {
        id: PRESET_SAVE_TOAST,
      });
    } finally {
      setSaving(false);
    }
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
                    <Input placeholder="e.g. Budget extraction" disabled={saving} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="gatewayModelId"
              render={({ field }) => {
                const selectedModel = languageModels.find((m) => m.id === field.value);
                return (
                  <FormItem className="flex flex-col">
                    <FormLabel>Model</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild disabled={saving}>
                        <FormControl>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                          >
                            {selectedModel
                              ? `${selectedModel.name} (${selectedModel.provider})${selectedModel.stale ? " · stale" : ""}`
                              : "Select model…"}
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Search models…" />
                          <CommandEmpty>No model found.</CommandEmpty>
                          <CommandList>
                            <CommandGroup>
                              {languageModels.map((m) => (
                                <CommandItem
                                  key={m.id}
                                  value={m.id}
                                  onSelect={(currentValue) => {
                                    field.onChange(currentValue === field.value ? "" : currentValue);
                                  }}
                                >
                                  <Check
                                    className={`mr-2 h-4 w-4 flex-shrink-0 ${
                                      field.value === m.id ? "opacity-100" : "opacity-0"
                                    }`}
                                  />
                                  {m.name} ({m.provider})
                                  {m.stale && <span className="ml-2 text-xs text-muted-foreground">stale</span>}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                );
              }}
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
                      disabled={saving}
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
                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={saving} />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
