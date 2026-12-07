"use client";

import { BanknoteIcon, NotebookPenIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dollarsToCents, formatCents } from "@/lib/campground/money";
import {
  markRefundedOffline,
  recordOfflinePayment,
  updateRegistrationNotes,
} from "../actions";
import type { AdminRegistration } from "../schema";

/** "Owes $X" and "Paid offline" tags, shared by the list and the modal. */
export function OfficePaymentBadges({
  registration,
}: {
  registration: Pick<
    AdminRegistration,
    "status" | "amountOwing" | "paidOffline"
  >;
}) {
  const owing =
    registration.status === "registered" ? (registration.amountOwing ?? 0) : 0;
  return (
    <>
      {owing > 0 && (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200"
        >
          Owes {formatCents(owing)}
        </Badge>
      )}
      {registration.paidOffline && (
        <Badge variant="outline" className="text-muted-foreground">
          Paid offline
        </Badge>
      )}
    </>
  );
}

function NotesEditor({
  registrationId,
  initial,
  onSaved,
}: {
  registrationId: string;
  initial: string | null;
  onSaved: () => void;
}) {
  const [notes, setNotes] = useState(initial ?? "");
  const [isPending, startTransition] = useTransition();
  const dirty = notes.trim() !== (initial ?? "").trim();

  return (
    <div className="space-y-2">
      <Label htmlFor="admin-notes" className="flex items-center gap-1">
        <NotebookPenIcon className="size-4" />
        Office notes
      </Label>
      <Textarea
        id="admin-notes"
        placeholder="e.g. Paying the balance in cash at drop-off"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={3}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!dirty || isPending}
        onClick={() =>
          startTransition(async () => {
            try {
              await updateRegistrationNotes({
                registrationId,
                adminNotes: notes,
              });
              toast.success("Notes saved");
              onSaved();
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Could not save notes",
              );
            }
          })
        }
      >
        {isPending ? "Saving..." : "Save notes"}
      </Button>
    </div>
  );
}

function RecordPaymentForm({
  registrationId,
  amountOwing,
  onSaved,
}: {
  registrationId: string;
  amountOwing: number;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState((amountOwing / 100).toFixed(2));
  const [method, setMethod] = useState("");
  const [isPending, startTransition] = useTransition();
  const cents = dollarsToCents(amount);

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor="payment-amount">Amount received</Label>
        <Input
          id="payment-amount"
          inputMode="decimal"
          className="w-32"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="payment-method">Method</Label>
        <Input
          id="payment-method"
          className="w-40"
          placeholder="e-transfer, cash..."
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        />
      </div>
      <Button
        size="sm"
        disabled={!(cents > 0) || isPending}
        onClick={() =>
          startTransition(async () => {
            try {
              await recordOfflinePayment({
                registrationId,
                amount: cents,
                method,
              });
              toast.success("Payment recorded");
              onSaved();
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Could not record payment",
              );
            }
          })
        }
      >
        <BanknoteIcon className="size-4" />
        {isPending ? "Saving..." : "Record payment"}
      </Button>
    </div>
  );
}

function MarkRefundedDialog({
  registrationId,
  pricePaid,
  onSaved,
}: {
  registrationId: string;
  pricePaid: number;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState((pricePaid / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [isPending, startTransition] = useTransition();
  const cents = dollarsToCents(amount);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" size="sm">
          Mark refunded
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mark refunded</AlertDialogTitle>
          <AlertDialogDescription>
            This registration was paid offline, so nothing is sent through
            Stripe. Return the money yourself, then record it here.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="offline-refund-amount">Amount refunded</Label>
            <Input
              id="offline-refund-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="offline-refund-reason">Reason</Label>
            <Textarea
              id="offline-refund-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending || !reason.trim() || !(cents >= 0)}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault();
              startTransition(async () => {
                try {
                  await markRefundedOffline({
                    registrationId,
                    amount: cents,
                    reason,
                  });
                  toast.success("Marked refunded");
                  setOpen(false);
                  onSaved();
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Could not save",
                  );
                }
              });
            }}
          >
            {isPending ? "Saving..." : "Mark refunded"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The office's side of a registration: notes for whoever meets the family,
 * money still to collect, and (admin only) recording offline payments and
 * refunds.
 */
export function OfficePaymentSection({
  registration,
  userRole,
  onChanged,
}: {
  registration: AdminRegistration;
  userRole: "admin" | "hcp" | "staff";
  onChanged: () => void;
}) {
  const isAdmin = userRole === "admin";
  const owing =
    registration.status === "registered" ? (registration.amountOwing ?? 0) : 0;
  const offlineOnly =
    registration.paidOffline && !registration.stripePaymentIntentId;

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
        Office
        <OfficePaymentBadges registration={registration} />
      </h3>

      {owing > 0 && (
        <p className="text-sm">
          <span className="font-medium">{formatCents(owing)}</span> still to
          collect from this family.
        </p>
      )}

      {isAdmin && registration.status === "registered" && owing > 0 && (
        <RecordPaymentForm
          key={owing}
          registrationId={registration.id}
          amountOwing={owing}
          onSaved={onChanged}
        />
      )}

      <NotesEditor
        key={registration.adminNotes ?? ""}
        registrationId={registration.id}
        initial={registration.adminNotes}
        onSaved={onChanged}
      />

      {isAdmin && registration.status === "registered" && offlineOnly && (
        <MarkRefundedDialog
          registrationId={registration.id}
          pricePaid={registration.pricePaid ?? 0}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
