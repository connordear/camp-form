"use client";

import Link from "next/link";
import { CheckoutStatusBadge } from "@/components/registration/checkout-status-badge";
import { SignupClosedNote } from "@/components/registration/signup-closed-note";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { stepFixHref } from "@/lib/registration-steps";
import { cn } from "@/lib/utils";
import type { CheckoutCamper, CheckoutRegistration } from "./actions";

type CamperCardProps = {
  camper: CheckoutCamper;
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
};

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(cents / 100);
}

function RegistrationRow({
  registration,
  selected,
  onToggle,
}: {
  registration: CheckoutRegistration;
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const { status, incompleteSteps } = registration;
  const canSelect = status === "ready";

  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {canSelect && (
            <input
              id={`reg-${registration.id}`}
              type="checkbox"
              checked={selected}
              onChange={() => onToggle(registration.id)}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-medium">{registration.campName}</span>
              <CheckoutStatusBadge status={status} className="text-xs" />
            </div>
            <p className="text-muted-foreground text-sm">
              {registration.campDates}
              {registration.numDays && ` (${registration.numDays} days)`}
            </p>
          </div>
        </div>
        <span className="font-semibold whitespace-nowrap">
          {formatPrice(registration.price)}
        </span>
      </div>

      {status === "closed" && (
        <SignupClosedNote
          className="mt-2"
          formsLeft={(incompleteSteps?.length ?? 0) > 0}
        />
      )}

      {(status === "incomplete" || status === "closed") &&
        incompleteSteps &&
        incompleteSteps.length > 0 && (
          <div className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
              Missing:{" "}
              {incompleteSteps.map((step, i) => (
                <span key={step.step}>
                  {i > 0 && ", "}
                  <Link
                    href={stepFixHref(step.step, {
                      camperId: registration.camperId,
                      registrationId: registration.id,
                    })}
                    className="underline underline-offset-2 hover:opacity-80"
                  >
                    {step.label}
                  </Link>
                </span>
              ))}
            </p>
          </div>
        )}
    </>
  );

  if (canSelect) {
    return (
      <label
        htmlFor={`reg-${registration.id}`}
        className={cn(
          "block rounded-lg border p-3 transition-colors cursor-pointer hover:border-primary/50",
          selected && "border-primary bg-primary/5",
        )}
      >
        {content}
      </label>
    );
  }

  return (
    <div className="rounded-lg border p-3 transition-colors">{content}</div>
  );
}

export function CamperCard({ camper, selectedIds, onToggle }: CamperCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{camper.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {camper.registrations.map((registration) => (
          <RegistrationRow
            key={registration.id}
            registration={registration}
            selected={selectedIds.has(registration.id)}
            onToggle={onToggle}
          />
        ))}
      </CardContent>
    </Card>
  );
}
