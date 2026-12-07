import { Badge } from "@/components/ui/badge";
import type { CheckoutStatus } from "@/lib/registration-completeness";
import { cn } from "@/lib/utils";

// Unfinished is not an error: amber, the same as the wizard's step marks.
// Red is kept for things that actually went wrong.
const STATUS = {
  incomplete: {
    label: "In progress",
    variant: "outline",
    className:
      "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  ready: { label: "Ready to pay", variant: "secondary", className: "" },
  closed: {
    label: "Sign-up closed",
    variant: "outline",
    className: "text-muted-foreground",
  },
  paid: { label: "Paid", variant: "default", className: "" },
  refunded: { label: "Refunded", variant: "outline", className: "" },
} as const;

/** A registration's state as a family reads it. */
export function CheckoutStatusBadge({
  status,
  className,
}: {
  status: CheckoutStatus;
  className?: string;
}) {
  const { label, variant, className: tone } = STATUS[status];
  return (
    <Badge variant={variant} className={cn(tone, className)}>
      {label}
    </Badge>
  );
}
