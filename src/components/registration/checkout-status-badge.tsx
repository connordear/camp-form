import { Badge } from "@/components/ui/badge";
import type { CheckoutStatus } from "@/lib/registration-completeness";

const STATUS = {
  incomplete: { label: "Incomplete", variant: "destructive" },
  ready: { label: "Ready", variant: "secondary" },
  paid: { label: "Paid", variant: "default" },
  refunded: { label: "Refunded", variant: "outline" },
} as const;

/** A registration's state as a family reads it. */
export function CheckoutStatusBadge({
  status,
  className,
}: {
  status: CheckoutStatus;
  className?: string;
}) {
  const { label, variant } = STATUS[status];
  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  );
}
