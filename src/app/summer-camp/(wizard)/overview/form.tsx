"use client";
import { createId } from "@paralleldrive/cuid2";
import { useMemo, useRef, useState } from "react";
import type { CollapsibleFormCardRef } from "@/components/forms/collapsible-form-card";
import AutoSaveIndicator from "@/components/forms/save-indicator";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/hooks/use-camp-form";
import { useManualFormRegistry } from "@/hooks/use-form-registry";
import { useHashTarget } from "@/hooks/use-hash-target";
import { camperAnchor } from "@/lib/registration-steps";
import type { Camp } from "@/lib/types/common-types";
import { cn } from "@/lib/utils";
import { newRegistration, OverviewFieldGroup } from "./field";
import type { CampFormUser } from "./schema";
import { formSchema, saveCampersSchema } from "./schema";
import useOverviewAutoSave, {
  type CampFormApi,
} from "./use-auto-save-overview";

type RegistrationFormProps = {
  user: CampFormUser;
  camps: Camp[];
  year: number;
  /** Campers with a paid or refunded registration in any year: never deletable. */
  paidCamperIds: string[];
};

/** Scrolls into view and highlights briefly when the URL hash names it. */
function HashTarget({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = useState(false);
  useHashTarget(id, () => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setHighlight(true);
    setTimeout(() => setHighlight(false), 2000);
  });
  return (
    <div
      ref={ref}
      id={id}
      className={cn(
        "scroll-mt-20 rounded-md transition-shadow",
        highlight && "ring-2 ring-primary ring-offset-4 ring-offset-card",
        className,
      )}
    >
      {children}
    </div>
  );
}

export default function OverviewForm({
  user,
  camps,
  year,
  paidCamperIds,
}: RegistrationFormProps) {
  const form = useAppForm({
    defaultValues: {
      campers: saveCampersSchema.parse(user.campers),
    },
    validators: {
      onChange: formSchema,
    },
  });

  const { status, lastSaved, forceSave } = useOverviewAutoSave(
    form as unknown as CampFormApi,
  );

  const withHistory = useMemo(() => new Set(paidCamperIds), [paidCamperIds]);
  // Campers from past years with nothing chosen for this one show as a
  // single line until the family registers them. Decided once, so removing
  // a camp again does not fold the camper away mid-edit.
  const [returningIds] = useState(
    () =>
      new Set(
        user.campers
          .filter((c) => withHistory.has(c.id) && c.registrations.length === 0)
          .map((c) => c.id),
      ),
  );
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(
    () => new Set(),
  );
  const isCollapsed = (id: string) =>
    returningIds.has(id) && !registeredIds.has(id);

  // Overview page doesn't have a collapsible card, so we use a null ref
  const cardRef = useRef<CollapsibleFormCardRef>(null);

  useManualFormRegistry({
    cardRef,
    isDirty: () => !(status === "saved" || status === "idle"),
    validate: async () => form.state.isValid,
    save: async () => {
      // If already saved or idle (nothing to save), return success
      if (status === "saved" || status === "idle") return true;
      // Force save and return result
      return await forceSave();
    },
  });

  return (
    <>
      <Card className="flex-1 max-w-xl m-auto">
        <CardHeader>
          <CardTitle>Who's coming to camp this summer ({year})?</CardTitle>
          <CardDescription className="flex flex-col gap-3 mt-1">
            <p>
              Add each camper and choose their camps. You can work on several
              campers and camps at once.
            </p>
            <p>
              Addresses, medical info and emergency contacts are saved with your
              account and carry over between campers and years, so you only need
              to update what has changed.
            </p>
            <p>
              When you finish each page, click Save &amp; Continue to move to
              the next one.
            </p>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              //  form.handleSubmit();
            }}
          >
            <form.Field name="campers" mode="array">
              {(field) => (
                <FieldGroup className="flex flex-col gap-3">
                  {field.state.value.map((camper, i) =>
                    isCollapsed(camper.id) ? null : (
                      <HashTarget key={camper.id} id={camperAnchor(camper.id)}>
                        <OverviewFieldGroup
                          form={form}
                          camps={camps}
                          year={year}
                          fields={`campers[${i}]`}
                          canRemove={!withHistory.has(camper.id)}
                          onRemove={() => field.removeValue(i)}
                        />
                      </HashTarget>
                    ),
                  )}
                  {field.state.value.some((c) => isCollapsed(c.id)) && (
                    <section
                      aria-labelledby="returning-campers"
                      className="flex flex-col gap-2"
                    >
                      <h3
                        id="returning-campers"
                        className="text-sm font-medium text-muted-foreground"
                      >
                        From past years
                      </h3>
                      {field.state.value.map((camper, i) => {
                        if (!isCollapsed(camper.id)) return null;
                        const next = newRegistration(camps, camper);
                        const name =
                          `${camper.firstName} ${camper.lastName}`.trim() ||
                          "Unnamed camper";
                        return (
                          <HashTarget
                            key={camper.id}
                            id={camperAnchor(camper.id)}
                            className="flex flex-wrap items-center justify-between gap-3 border p-3"
                          >
                            <span className="font-medium">{name}</span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!next}
                              aria-label={`Register ${name} for ${year}`}
                              onClick={() => {
                                if (!next) return;
                                form.pushFieldValue(
                                  `campers[${i}].registrations`,
                                  next,
                                );
                                setRegisteredIds((prev) =>
                                  new Set(prev).add(camper.id),
                                );
                              }}
                            >
                              Register for {year}
                            </Button>
                          </HashTarget>
                        );
                      })}
                    </section>
                  )}
                  <Button
                    onClick={() =>
                      field.pushValue({
                        id: createId(),
                        userId: user.id,
                        firstName: "",
                        lastName: "",
                        dateOfBirth: "2000-01-01",
                        registrations: [],
                      })
                    }
                    type="button"
                  >
                    Add Camper
                  </Button>
                </FieldGroup>
              )}
            </form.Field>
          </form>
        </CardContent>
      </Card>

      <div className="hidden md:block">
        <AutoSaveIndicator status={status} lastSaved={lastSaved} />
      </div>
    </>
  );
}
