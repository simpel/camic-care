"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import type { listInviteCodes } from "@repo/db/queries";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";

type InviteCode = Awaited<ReturnType<typeof listInviteCodes>>[number];

type CodeStatus = "active" | "revoked" | "expired" | "exhausted";

function codeStatus(code: InviteCode): CodeStatus {
  if (code.revokedAt) return "revoked";
  if (code.expiresAt && code.expiresAt < new Date()) return "expired";
  if (code.useCount >= code.maxUses) return "exhausted";
  return "active";
}

const STATUS_LABELS: Record<CodeStatus, string> = {
  active: "Active",
  revoked: "Revoked",
  expired: "Expired",
  exhausted: "Exhausted",
};

// Shape of an InviteCode as it comes back over JSON — same fields, but
// dates are ISO strings rather than Date objects.
type InviteCodeJson = Omit<InviteCode, "createdAt" | "expiresAt" | "revokedAt"> & {
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
};

function parseInviteCode(code: InviteCodeJson): InviteCode {
  return {
    ...code,
    createdAt: new Date(code.createdAt),
    expiresAt: code.expiresAt ? new Date(code.expiresAt) : null,
    revokedAt: code.revokedAt ? new Date(code.revokedAt) : null,
  };
}

async function generateCodes(input: {
  count: number;
  maxUses: number;
  label?: string;
  expiresAt?: string;
}): Promise<InviteCode[]> {
  const response = await fetch("/api/admin/invite-codes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to generate codes");
  }
  const { codes }: { codes: InviteCodeJson[] } = await response.json();
  // The API route returns dates as JSON strings, but the table renders them
  // as Date objects (matching what the server-rendered initial props carry
  // across the RSC boundary) — parse them back before merging into state.
  return codes.map(parseInviteCode);
}

async function revokeCode(id: string): Promise<void> {
  const response = await fetch(`/api/admin/invite-codes/${id}`, { method: "DELETE" });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to revoke code");
  }
}

export function InviteCodesTable({ initialCodes }: { initialCodes: InviteCode[] }) {
  const [codes, setCodes] = useState<InviteCode[]>(initialCodes);
  const [count, setCount] = useState("1");
  const [maxUses, setMaxUses] = useState("1");
  const [label, setLabel] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const created = await generateCodes({
        count: Number(count),
        maxUses: Number(maxUses),
        label: label.trim() || undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setCodes((prev) => [...created, ...prev]);
      toast.success(created.length === 1 ? "Code generated" : `${created.length} codes generated`);
      setCount("1");
      setLabel("");
      setExpiresAt("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to generate codes.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRevoke(id: string) {
    setRevokingId(id);
    try {
      await revokeCode(id);
      setCodes((prev) =>
        prev.map((code) => (code.id === id ? { ...code, revokedAt: new Date() } : code)),
      );
      toast.success("Code revoked");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to revoke code.");
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Heading size="h4">Invite codes</Heading>
        <p className="text-muted-foreground text-sm">
          Codes unlock the site at /waitlist. Generate a batch to hand out however you like.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={handleGenerate}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="count">Count</Label>
          <Input
            id="count"
            type="number"
            min={1}
            max={200}
            className="w-24"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            disabled={generating}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="maxUses">Max uses each</Label>
          <Input
            id="maxUses"
            type="number"
            min={1}
            max={1000}
            className="w-28"
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
            disabled={generating}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="label">Label (optional)</Label>
          <Input
            id="label"
            placeholder="e.g. launch batch"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            disabled={generating}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="expiresAt">Expires (optional)</Label>
          <Input
            id="expiresAt"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            disabled={generating}
          />
        </div>
        <Button type="submit" disabled={generating}>
          {generating ? <Loader2 className="animate-spin" /> : <Plus />}
          {generating ? "Generating…" : "Generate"}
        </Button>
      </form>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Label</TableHead>
              <TableHead>Uses</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {codes.map((code) => {
              const status = codeStatus(code);
              return (
                <TableRow key={code.id}>
                  <TableCell className="font-mono">{code.code}</TableCell>
                  <TableCell className="text-muted-foreground">{code.label || "—"}</TableCell>
                  <TableCell className="tabular-nums">
                    {code.useCount} / {code.maxUses}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {code.expiresAt ? code.expiresAt.toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={status === "active" ? "secondary" : "outline"}>
                      {STATUS_LABELS[status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {code.createdAt.toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={status !== "active" || revokingId === code.id}
                      onClick={() => handleRevoke(code.id)}
                    >
                      {revokingId === code.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Revoke"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={errorMessage !== null}
        onOpenChange={(open) => {
          if (!open) setErrorMessage(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Something went wrong</AlertDialogTitle>
            <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
