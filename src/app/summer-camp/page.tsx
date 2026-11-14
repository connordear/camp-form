import { HistoryIcon, SunIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutStatusBadge } from "@/components/registration/checkout-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireAuth } from "@/lib/auth-helpers";
import { formatCents } from "@/lib/campground/money";
import { groupRegistrationsByYear } from "@/lib/registration-history";
import { camperAnchor, stepFixHref, stepHref } from "@/lib/registration-steps";
import { getCampersForUser } from "@/lib/services/camper-service";
import { getUpcomingCampYear } from "@/lib/services/home-service";
import {
  type CheckoutCamper,
  type CheckoutRegistration,
  getCheckoutCampers,
} from "@/lib/services/registration-progress";
import {
  getRegistrationHistoryForUser,
  type RegistrationHistoryItem,
} from "@/lib/services/registration-service";
import { formatDateRangeWithYear } from "@/lib/utils";

export const metadata: Metadata = { title: "My registrations" };

function ThisYearRow({
  camper,
  registration,
}: {
  camper: CheckoutCamper;
  registration: CheckoutRegistration;
}) {
  const { status, incompleteSteps } = registration;
  return (
    <li>
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-medium flex flex-wrap items-center gap-2">
                {camper.name} · {registration.campName}
                <CheckoutStatusBadge status={status} />
              </p>
              <p className="text-sm text-muted-foreground">
                {registration.campDates}
                {registration.numDays && ` (${registration.numDays} days)`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-sm tabular-nums">
                {formatCents(registration.price)}
              </p>
              {status === "ready" && (
                <Button asChild size="sm">
                  <Link href={stepHref("checkout")}>Pay</Link>
                </Button>
              )}
            </div>
          </div>
          {status === "incomplete" && incompleteSteps && (
            <div className="rounded-md border border-destructive/20 bg-destructive/5 p-2 text-sm">
              <span className="font-medium text-destructive">Still to do:</span>{" "}
              {incompleteSteps.map((step, i) => (
                <span key={step.step}>
                  {i > 0 && ", "}
                  <Link
                    href={stepFixHref(step.step, {
                      camperId: camper.id,
                      registrationId: registration.id,
                    })}
                    className="underline underline-offset-2 hover:opacity-80"
                  >
                    {step.label}
                  </Link>
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </li>
  );
}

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

function EmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-8 text-center text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * "My registrations": this summer's registrations and what each still
 * needs, then past summers, read-only. The wizard registers for this summer.
 */
export default async function RegistrationHubPage() {
  const [session, year] = await Promise.all([
    requireAuth(),
    getUpcomingCampYear(),
  ]);
  const userId = session.user.id;
  const [familyCampers, thisYear, history] = await Promise.all([
    getCampersForUser(userId).then((u) => u?.campers ?? []),
    year === null ? Promise.resolve([]) : getCheckoutCampers(userId, year),
    getRegistrationHistoryForUser(userId),
  ]);

  // First-time families go straight to adding campers.
  if (year !== null && familyCampers.length === 0) {
    redirect(stepHref("overview"));
  }

  const pastYears = groupRegistrationsByYear(history, year);
  const cameBefore = new Set(history.map((h) => h.camperId));
  const attending = new Set(
    thisYear.flatMap((c) =>
      c.registrations.some((r) => r.status !== "refunded") ? [c.id] : [],
    ),
  );
  const notYetRegistered =
    year === null
      ? []
      : familyCampers.filter(
          (c) => cameBefore.has(c.id) && !attending.has(c.id),
        );
  const hasDrafts = thisYear.some((c) =>
    c.registrations.some(
      (r) => r.status === "incomplete" || r.status === "ready",
    ),
  );
  const rows = thisYear.flatMap((camper) =>
    camper.registrations.map((registration) => ({ camper, registration })),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <h1 className="text-3xl font-bold">My registrations</h1>

      {year === null ? (
        <section aria-labelledby="this-summer" className="space-y-3">
          <h2 id="this-summer" className="sr-only">
            Next summer
          </h2>
          <EmptyCard>
            <SunIcon className="size-10" aria-hidden />
            <p>
              Registration for next summer isn't open yet. Check back once next
              year's camps are announced.
            </p>
          </EmptyCard>
        </section>
      ) : (
        <section aria-labelledby="this-summer" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="this-summer" className="text-xl font-semibold">
              Summer {year}
            </h2>
            <Button asChild>
              <Link href={stepHref("overview")}>
                {hasDrafts ? "Continue registration" : "Register campers"}
              </Link>
            </Button>
          </div>

          {rows.length === 0 && notYetRegistered.length === 0 && (
            <EmptyCard>
              <p>You haven't registered anyone for Summer {year} yet.</p>
            </EmptyCard>
          )}

          {rows.length > 0 && (
            <ul className="space-y-3">
              {rows.map(({ camper, registration }) => (
                <ThisYearRow
                  key={registration.id}
                  camper={camper}
                  registration={registration}
                />
              ))}
            </ul>
          )}

          {notYetRegistered.length > 0 && (
            <ul className="space-y-2">
              {notYetRegistered.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3"
                >
                  <p className="text-sm">
                    {c.firstName} isn't registered for {year} yet.
                  </p>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`${stepHref("overview")}#${camperAnchor(c.id)}`}
                    >
                      Register
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {pastYears.length > 0 && (
        <section aria-labelledby="past-summers" className="space-y-6">
          <h2
            id="past-summers"
            className="flex items-center gap-2 text-xl font-semibold"
          >
            <HistoryIcon className="size-5" aria-hidden />
            Past summers
          </h2>
          {pastYears.map(({ year: pastYear, items }) => (
            <section
              key={pastYear}
              aria-labelledby={`summer-${pastYear}`}
              className="space-y-3"
            >
              <h3
                id={`summer-${pastYear}`}
                className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Summer {pastYear}
              </h3>
              <ul className="space-y-3">
                {items.map((r) => (
                  <PastRow key={r.id} registration={r} />
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}
    </div>
  );
}
