"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dollarsToCents, formatCents } from "@/lib/campground/money";
import type { AdminDraft } from "@/lib/services/draft-admin-service";
import { registerManually } from "../actions";

const toDollars = (cents: number) => (cents / 100).toFixed(2);

/**
 * Registers a draft by hand for a family who called in: after sign-up
 * closed, or paying by e-transfer or in person. What is still owing shows
 * on the registration and its printout until the office records it.
 */
export function RegisterManuallyDialog({
  draft,
  onClose,
  onRegistered,
}: {
  draft: AdminDraft | null;
  onClose: () => void;
  onRegistered: () => void;
}) {
  const [received, setReceived] = useState("0.00");
  const [owing, setOwing] = useState("0.00");
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();

  // Start each draft with the full price still owing.
  useEffect(() => {
    if (!draft) return;
    setReceived("0.00");
    setOwing(toDollars(draft.price));
    setNote("");
  }, [draft]);

  const receivedCents = dollarsToCents(received);
  const owingCents = dollarsToCents(owing);
  const valid = receivedCents >= 0 && owingCents >= 0;

  const onReceivedChange = (value: string) => {
    setReceived(value);
    // Keep "still owing" as the rest of the price while they type.
    const cents = dollarsToCents(value);
    if (draft && cents >= 0) {
      setOwing(toDollars(Math.max(draft.price - cents, 0)));
    }
  };

  const submit = () => {
    if (!draft || !valid) return;
    startTransition(async () => {
      try {
        await registerManually({
          registrationId: draft.id,
          amountReceived: receivedCents,
          amountOwing: owingCents,
          note,
        });
        toast.success(`${draft.camperName} is registered`);
        onRegistered();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not register");
      }
    });
  };

  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {draft && (
          <>
            <DialogHeader>
              <DialogTitle>Register {draft.camperName}</DialogTitle>
              <DialogDescription>
                {draft.campName} · {draft.priceName} ·{" "}
                {formatCents(draft.price)}. Payment is taken by the office
                (e-transfer, cash or cheque), not online.
              </DialogDescription>
            </DialogHeader>

            {draft.incompleteSteps.length > 0 && (
              <div className="flex gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                <p>
                  Still missing:{" "}
                  {draft.incompleteSteps.map((s) => s.label).join(", ")}. The
                  family can finish these online later, or at camp.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="amount-received">Received now</Label>
                <Input
                  id="amount-received"
                  inputMode="decimal"
                  value={received}
                  onChange={(e) => onReceivedChange(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="amount-owing">Still owing (pay at camp)</Label>
                <Input
                  id="amount-owing"
                  inputMode="decimal"
                  value={owing}
                  onChange={(e) => setOwing(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="register-note">Office note</Label>
              <Textarea
                id="register-note"
                placeholder="e.g. Called Dec 6, paying cash at drop-off"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={!valid || isPending}>
                {isPending ? "Registering..." : "Register"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
