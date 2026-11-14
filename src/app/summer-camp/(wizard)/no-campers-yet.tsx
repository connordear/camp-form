import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { stepHref } from "@/lib/registration-steps";

/** A later step's empty state: nobody has a camp chosen for this summer. */
export function NoCampersYet({ year }: { year: number }) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <p className="text-muted-foreground">
          No campers are registered for Summer {year} yet. Choose camps for your
          campers first.
        </p>
        <Button asChild variant="outline">
          <Link href={stepHref("overview")}>Go to Campers &amp; camps</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
