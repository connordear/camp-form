import { Card, CardContent } from "@/components/ui/card";

/** A tab's empty state: a short, centred message, sometimes with a link. */
export function EmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-8 text-center text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  );
}
