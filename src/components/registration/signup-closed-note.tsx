import { PhoneIcon } from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Told to a family whose draft is past the sign-up cutoff: online payment is
 * off, but the office may still take a late registration.
 */
export function SignupClosedNote({
  formsLeft = false,
  className,
}: {
  /** Whether to remind them they can still finish the forms. */
  formsLeft?: boolean;
  className?: string;
}) {
  const { contactPhone, contactEmail } = siteConfig;
  return (
    <div
      className={cn(
        "flex gap-2 rounded-md border bg-muted/50 p-2 text-xs text-muted-foreground",
        className,
      )}
    >
      <PhoneIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p>
        Online sign-up for this camp has closed. Contact the camp office
        {contactPhone && (
          <>
            {" "}
            at{" "}
            <a href={`tel:${contactPhone}`} className="underline">
              {contactPhone}
            </a>
          </>
        )}
        {contactEmail && (
          <>
            {contactPhone ? " or " : " at "}
            <a href={`mailto:${contactEmail}`} className="underline">
              {contactEmail}
            </a>
          </>
        )}{" "}
        to ask about a late registration.
        {formsLeft && " You can still finish the forms below in the meantime."}
      </p>
    </div>
  );
}
