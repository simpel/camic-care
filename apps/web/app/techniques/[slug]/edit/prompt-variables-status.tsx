"use client";

import { useMemo } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { extractPromptVariables } from "./prompt-variables";

export function PromptVariablesStatus({
  prompt,
  declaredVariables,
}: {
  prompt: string;
  declaredVariables: { name: string; label: string }[];
}) {
  const { unusedDeclared, unknownUsed } = useMemo(() => {
    const used = extractPromptVariables(prompt);
    const declaredNames = declaredVariables.map((variable) => variable.name);

    return {
      unusedDeclared: declaredVariables.filter((variable) => !used.includes(variable.name)),
      unknownUsed: used.filter((name) => !declaredNames.includes(name)),
    };
  }, [prompt, declaredVariables]);

  if (unusedDeclared.length === 0 && unknownUsed.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs">
      {unknownUsed.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <TriangleAlertIcon className="size-3.5 shrink-0 text-destructive" />
          <span className="text-muted-foreground">Used in prompt but not declared:</span>
          {unknownUsed.map((name) => (
            <Badge key={name} variant="destructive">
              {`{{${name}}}`}
            </Badge>
          ))}
        </div>
      )}
      {unusedDeclared.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <TriangleAlertIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">Declared but unused:</span>
          {unusedDeclared.map((variable) => (
            <Badge key={variable.name} variant="secondary">
              {variable.label}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
