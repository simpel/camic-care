"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import type { listWaitlistEntries } from "@repo/db/queries";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";

type WaitlistEntry = Awaited<ReturnType<typeof listWaitlistEntries>>[number];

async function sendInvite(id: string): Promise<{ code: string }> {
  const response = await fetch(`/api/admin/waitlist/${id}/invite`, { method: "POST" });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to send invite");
  }
  return response.json();
}

export function WaitlistTable({ initialEntries }: { initialEntries: WaitlistEntry[] }) {
  const [entries] = useState<WaitlistEntry[]>(initialEntries);
  // Codes sent during this page visit — entry.inviteCode won't reflect them
  // until the page reloads, so track them separately rather than fabricating
  // a fake relation object.
  const [sentCodes, setSentCodes] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSendInvite(id: string, email: string) {
    setSendingId(id);
    try {
      const { code } = await sendInvite(id);
      setSentCodes((prev) => ({ ...prev, [id]: code }));
      toast.success(`Invite sent to ${email}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to send invite.");
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Waiting list</h2>
        <p className="text-muted-foreground text-sm">
          Sending an invite mints a single-use code and emails it to the person.
        </p>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Invited</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => {
              const sentCode = sentCodes[entry.id];
              const invited = Boolean(entry.invitedAt) || Boolean(sentCode);
              const code = sentCode ?? entry.inviteCode?.code;
              return (
                <TableRow key={entry.id}>
                  <TableCell className="font-medium">{entry.email}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {entry.createdAt.toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {invited ? (
                      <Badge variant="outline">{code ? `Sent · ${code}` : "Sent"}</Badge>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={invited || sendingId === entry.id}
                      onClick={() => handleSendInvite(entry.id, entry.email)}
                    >
                      {sendingId === entry.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Send invite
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
