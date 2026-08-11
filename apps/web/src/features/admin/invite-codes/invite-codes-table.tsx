"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Send, UserPlus } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { PageIntro } from "@repo/ui/components/page-intro";
import { StatTile } from "@repo/ui/components/stat-tile";
import type { listInviteCodes, listWaitlistEntries } from "@repo/db/queries";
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
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import { Textarea } from "@repo/ui/shadcn/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import { joinWaitlist } from "@/src/features/waitlist/actions";

type InviteCode = Awaited<ReturnType<typeof listInviteCodes>>[number];
type WaitlistEntry = Awaited<ReturnType<typeof listWaitlistEntries>>[number];

type CodeStatus = "active" | "revoked" | "expired" | "consumed";

function codeStatus(code: InviteCode): CodeStatus {
  if (code.revokedAt) return "revoked";
  if (code.expiresAt && code.expiresAt < new Date()) return "expired";
  if (code.consumedAt) return "consumed";
  return "active";
}

const STATUS_LABELS: Record<CodeStatus, string> = {
  active: "Active",
  revoked: "Revoked",
  expired: "Expired",
  consumed: "Consumed",
};

// Shape of an InviteCode/WaitlistEntry as it comes back over JSON — same
// fields, but dates are ISO strings rather than Date objects.
type WaitlistEntryRefJson = {
  id: string;
  email: string;
  createdAt: string;
  invitedAt: string | null;
  inviteCodeId: string | null;
};

type InviteCodeJson = Omit<
  InviteCode,
  "createdAt" | "expiresAt" | "revokedAt" | "consumedAt" | "waitlistEntry"
> & {
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  consumedAt: string | null;
  waitlistEntry: WaitlistEntryRefJson | null;
};

type WaitlistEntryJson = Omit<WaitlistEntry, "createdAt" | "invitedAt" | "inviteCode"> & {
  createdAt: string;
  invitedAt: string | null;
  inviteCode: InviteCodeJson | null;
};

function parseInviteCode(code: InviteCodeJson): InviteCode {
  return {
    ...code,
    createdAt: new Date(code.createdAt),
    expiresAt: code.expiresAt ? new Date(code.expiresAt) : null,
    revokedAt: code.revokedAt ? new Date(code.revokedAt) : null,
    consumedAt: code.consumedAt ? new Date(code.consumedAt) : null,
    waitlistEntry: code.waitlistEntry
      ? {
          ...code.waitlistEntry,
          createdAt: new Date(code.waitlistEntry.createdAt),
          invitedAt: code.waitlistEntry.invitedAt ? new Date(code.waitlistEntry.invitedAt) : null,
        }
      : null,
  };
}

function parseWaitlistEntry(entry: WaitlistEntryJson): WaitlistEntry {
  return {
    ...entry,
    createdAt: new Date(entry.createdAt),
    invitedAt: entry.invitedAt ? new Date(entry.invitedAt) : null,
    inviteCode: entry.inviteCode ? parseInviteCode(entry.inviteCode) : null,
  };
}

function parseEmails(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

async function inviteWaitlistEntry(id: string, note?: string): Promise<{ code: string }> {
  const response = await fetch(`/api/admin/waitlist/${id}/invite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to send invite");
  }
  return response.json();
}

async function revokeCode(id: string): Promise<void> {
  const response = await fetch(`/api/admin/invite-codes/${id}`, { method: "DELETE" });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to revoke code");
  }
}

async function fetchCodes(): Promise<InviteCode[]> {
  const response = await fetch("/api/admin/invite-codes");
  if (!response.ok) throw new Error("Failed to load invite codes");
  const { codes }: { codes: InviteCodeJson[] } = await response.json();
  return codes.map(parseInviteCode);
}

async function fetchEntries(): Promise<WaitlistEntry[]> {
  const response = await fetch("/api/admin/waitlist");
  if (!response.ok) throw new Error("Failed to load waitlist");
  const { entries }: { entries: WaitlistEntryJson[] } = await response.json();
  return entries.map(parseWaitlistEntry);
}

type Row =
  | {
      kind: "code";
      id: string;
      email: string;
      code: string;
      label: string | null;
      expiresAt: Date | null;
      status: CodeStatus;
      createdAt: Date;
      joinedAt: Date | null;
    }
  | {
      kind: "waitlist";
      id: string;
      email: string;
      createdAt: Date;
    };

function buildRows(codes: InviteCode[], entries: WaitlistEntry[]): Row[] {
  const codeRows: Row[] = codes.map((code) => ({
    kind: "code",
    id: code.id,
    email: code.email,
    code: code.code,
    label: code.label,
    expiresAt: code.expiresAt,
    status: codeStatus(code),
    createdAt: code.createdAt,
    joinedAt: code.waitlistEntry?.createdAt ?? null,
  }));
  // A waitlist entry only gets its own row once — an entry that already has
  // a linked code is represented by that code's row (its "Joined" column).
  const waitlistRows: Row[] = entries
    .filter((entry) => !entry.inviteCode)
    .map((entry) => ({
      kind: "waitlist",
      id: entry.id,
      email: entry.email,
      createdAt: entry.createdAt,
    }));
  return [...codeRows, ...waitlistRows].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
}

function AddToWaitlistDialog({ onAdded }: { onAdded: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [emailsInput, setEmailsInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const emails = parseEmails(emailsInput);
    if (emails.length === 0) return;

    setSending(true);
    setErrorMessage(null);
    try {
      const results = await Promise.all(emails.map((email) => joinWaitlist(email)));
      const failed = results
        .map((result, i) => ({ result, email: emails[i] }))
        .filter((r) => r.result.status === "error");

      await onAdded();

      const succeededCount = emails.length - failed.length;
      if (succeededCount > 0) {
        toast.success(
          succeededCount === 1 ? "Added to waitlist" : `${succeededCount} added to waitlist`,
        );
      }
      if (failed.length > 0) {
        setErrorMessage(
          `${failed.length} email${failed.length === 1 ? "" : "s"} failed: ${failed
            .map((f) => `${f.email} (${f.result.status === "error" ? f.result.message : ""})`)
            .join("; ")}`,
        );
        return;
      }

      setEmailsInput("");
      setOpen(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to add to waitlist.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <UserPlus />
            Add to waitlist
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to waitlist</DialogTitle>
          <DialogDescription>
            Paste one or more emails (one per line, or comma-separated) — each one is added to
            the waitlist and gets a &quot;you&apos;re on the list&quot; confirmation email. Invite
            them from the table once they&apos;re ready.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleAdd}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="emails">Emails</Label>
            <Textarea
              id="emails"
              placeholder={"name@example.com\nanother@example.com"}
              value={emailsInput}
              onChange={(e) => setEmailsInput(e.target.value)}
              disabled={sending}
              required
              rows={3}
            />
          </div>
          {errorMessage && <p className="text-destructive text-sm">{errorMessage}</p>}
          <DialogFooter>
            <Button type="submit" disabled={sending}>
              {sending ? <Loader2 className="animate-spin" /> : <UserPlus />}
              {sending ? "Adding…" : "Add to waitlist"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type InviteTarget = { id: string; email: string };

function SendInviteDialog({
  targets,
  onSent,
  trigger,
}: {
  targets: InviteTarget[];
  onSent: () => Promise<void>;
  trigger: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const label = targets.length === 1 ? "Send invite" : `Send ${targets.length} invites`;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (targets.length === 0) return;

    setSending(true);
    try {
      const results = await Promise.allSettled(
        targets.map((target) => inviteWaitlistEntry(target.id, message.trim() || undefined)),
      );
      const succeeded = targets.filter((_, i) => results[i]?.status === "fulfilled");
      const failed = targets.filter((_, i) => results[i]?.status === "rejected");

      await onSent();

      if (succeeded.length > 0) {
        toast.success(
          succeeded.length === 1 ? `Invite sent to ${succeeded[0]?.email}` : `Sent ${succeeded.length} invites`,
        );
      }
      if (failed.length > 0) {
        toast.error(
          failed.length === 1
            ? `Failed to send invite to ${failed[0]?.email}`
            : `${failed.length} invite${failed.length === 1 ? "" : "s"} failed to send`,
        );
      }
      if (failed.length === 0) {
        setMessage("");
        setOpen(false);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {targets.length === 1
              ? `Mints a single-use code and emails it to ${targets[0]?.email}.`
              : `Mints a single-use code and emails it to each of the ${targets.length} selected people.`}
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSend}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="message">Personal message (optional)</Label>
            <Textarea
              id="message"
              placeholder="Optional personal note…"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={sending}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={sending}>
              {sending ? <Loader2 className="animate-spin" /> : <Send />}
              {sending ? "Sending…" : label}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InviteCodesTable({
  initialCodes,
  initialEntries,
}: {
  initialCodes: InviteCode[];
  initialEntries: WaitlistEntry[];
}) {
  const [codes, setCodes] = useState<InviteCode[]>(initialCodes);
  const [entries, setEntries] = useState<WaitlistEntry[]>(initialEntries);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const rows = useMemo(() => buildRows(codes, entries), [codes, entries]);
  const waitlistRowIds = useMemo(
    () => rows.filter((row) => row.kind === "waitlist").map((row) => row.id),
    [rows],
  );
  // "Invited" counts every code ever minted (any status) — each one is a
  // distinct person who was sent an invite, regardless of whether it's
  // since been used, expired, or revoked.
  const invitedCount = codes.length;
  const notInvitedCount = waitlistRowIds.length;

  async function refresh() {
    const [nextCodes, nextEntries] = await Promise.all([fetchCodes(), fetchEntries()]);
    setCodes(nextCodes);
    setEntries(nextEntries);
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

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setSelectedIds(checked ? new Set(waitlistRowIds) : new Set());
  }

  const selectedList = Array.from(selectedIds);
  const allSelected = waitlistRowIds.length > 0 && selectedList.length === waitlistRowIds.length;
  const selectedTargets: InviteTarget[] = rows.filter(
    (row): row is Row & { kind: "waitlist" } => row.kind === "waitlist" && selectedIds.has(row.id),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Waiting list</PageIntro.Title>
          <PageIntro.Description>
            Every invite is bound to one email — signup itself is rejected for anyone without an
            active code.
          </PageIntro.Description>
        </PageIntro.Main>
        <PageIntro.Actions>
          <AddToWaitlistDialog onAdded={refresh} />
        </PageIntro.Actions>
      </PageIntro>

      <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
        <StatTile label="Not invited" value={notInvitedCount} />
        <StatTile label="Invited" value={invitedCount} />
      </div>

      <div className="flex flex-col gap-2">
        <Heading size="h4">Invites</Heading>
        <p className="text-muted-foreground text-sm">
          Add people to the waitlist, then select who to invite — each invite is bound to one
          email and signup is rejected for anyone without an active code.
        </p>
      </div>

      {selectedList.length > 0 && (
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground text-sm">{selectedList.length} selected</span>
          <SendInviteDialog
            targets={selectedTargets}
            onSent={async () => {
              await refresh();
              setSelectedIds(new Set());
            }}
            trigger={
              <Button size="sm">
                {`Send ${selectedList.length} invite${selectedList.length === 1 ? "" : "s"}`}
              </Button>
            }
          />
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  indeterminate={selectedList.length > 0 && !allSelected}
                  disabled={waitlistRowIds.length === 0}
                  onCheckedChange={(checked) => toggleSelectAll(Boolean(checked))}
                  aria-label="Select all"
                />
              </TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Label</TableHead>
              <TableHead>Expires</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              if (row.kind === "code") {
                return (
                  <TableRow key={`code-${row.id}`}>
                    <TableCell />
                    <TableCell>{row.email}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.joinedAt ? row.joinedAt.toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell className="font-mono">{row.code}</TableCell>
                    <TableCell className="text-muted-foreground">{row.label || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.expiresAt ? row.expiresAt.toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={row.status === "active" ? "secondary" : "outline"}>
                        {STATUS_LABELS[row.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {row.createdAt.toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={row.status !== "active" || revokingId === row.id}
                        onClick={() => handleRevoke(row.id)}
                      >
                        {revokingId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Revoke"
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              }

              return (
                <TableRow key={`waitlist-${row.id}`} data-state={selectedIds.has(row.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(row.id)}
                      onCheckedChange={(checked) => toggleSelected(row.id, Boolean(checked))}
                      aria-label="Select row"
                    />
                  </TableCell>
                  <TableCell className="font-medium">{row.email}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {row.createdAt.toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell>
                    <Badge variant="outline">Waitlisted</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">—</TableCell>
                  <TableCell className="text-right">
                    <SendInviteDialog
                      targets={[{ id: row.id, email: row.email }]}
                      onSent={refresh}
                      trigger={
                        <Button variant="ghost" size="sm">
                          Send invite
                        </Button>
                      }
                    />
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
