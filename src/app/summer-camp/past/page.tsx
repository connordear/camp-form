import { HistoryIcon } from "lucide-react";
import type { Metadata } from "next";
import { CheckoutStatusBadge } from "@/components/registration/checkout-status-badge";
import { EmptyCard } from "@/components/registration/empty-card";
import { Card, CardContent } from "@/components/ui/card";
import { formatCents } from "@/lib/campground/money";
import { groupRegistrationsByYear } from "@/lib/registration-history";
import { getRegistrationContext } from "@/lib/services/registration-context";
import {
  getRegistrationHistoryForUser,
  type RegistrationHistoryItem,
} from "@/lib/services/registration-service";
import { formatDateRangeWithYear } from "@/lib/utils";

export const metadata: Metadata = { title: "Past registrations" };

function PastRow({ registration }: { registration: RegistrationHistoryItem }) {
  const refunded = registration.status === "refunded";
  const amount = refunded ? registration.refundAmount : registration.pricePaid;
  return (
    <li>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-medium flex flex-wrap items-center gap-2">
              {registration.camperName} · {registration.campName}
              <CheckoutStatusBadge status={refunded ? "refunded" : "paid"} />
            </p>
            <p className="text-sm text-muted-foreground">
              {formatDateRangeWithYear(
                registration.startDate,
                registration.endDate,
              )}
              {registration.numDays && ` (${registration.numDays} days)`}
            </p>
          </div>
          {amount !== null && (
            <p className="text-sm tabular-nums">
              {refunded ? "Refunded " : "Paid "}
              {formatCents(amount)}
            </p>
          )}
        </CardContent>
      </Card>
    </li>
  );
}

/**
 * The Past registrations tab: paid and refunded registrations from earlier
 * years, newest first, read-only.
 */
export default async function PastRegistrationsPage() {
  const { userId, year } = await getRegistrationContext();
  const pastYears = groupRegistrationsByYear(
    await getRegistrationHistoryForUser(userId),
    year,
  );

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-bold">Past registrations</h1>

      {pastYears.length === 0 && (
        <EmptyCard>
          <HistoryIcon className="size-10" aria-hidden />
          <p>Registrations from earlier years will show up here.</p>
        </EmptyCard>
      )}

      {pastYears.map(({ year: pastYear, items }) => (
        <section
          key={pastYear}
          aria-labelledby={`year-${pastYear}`}
          className="space-y-3"
        >
          <h2
            id={`year-${pastYear}`}
            className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {pastYear} camps
          </h2>
          <ul className="space-y-3">
            {items.map((r) => (
              <PastRow key={r.id} registration={r} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
