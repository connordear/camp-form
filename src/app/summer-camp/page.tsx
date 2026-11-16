import { SunIcon } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyCard } from "@/components/registration/empty-card";
import { stepHref } from "@/lib/registration-steps";
import { getRegistrationContext } from "@/lib/services/registration-context";

export const metadata: Metadata = { title: "Summer camp" };

/**
 * The Overview tab is the registration flow's first step. Between the last
 * camp ending and next year's camps being added there is no flow to show,
 * so this says registration isn't open yet.
 */
export default async function RegistrationOverviewPage() {
  const { year } = await getRegistrationContext();
  if (year !== null) redirect(stepHref("overview"));

  return (
    <div className="max-w-2xl">
      <h1 className="sr-only">Overview</h1>
      <EmptyCard>
        <SunIcon className="size-10" aria-hidden />
        <p>
          Registration for next year's camps isn't open yet. Check back once
          they're announced.
        </p>
      </EmptyCard>
    </div>
  );
}
