import { createId } from "@paralleldrive/cuid2";
import { useMemo } from "react";
import RegistrationBadge from "@/components/forms/registration-badge";
import RemoveButton from "@/components/forms/remove-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldLabel,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { withFieldGroup } from "@/hooks/use-camp-form";
import { campgroundToday, daysUntil } from "@/lib/campground/dates";
import type { Camp } from "@/lib/types/common-types";
import { formatDateRange, getDaysBetweenDates } from "@/lib/utils";
import type { Camper } from "./schema";

// Counts calendar days at camp, so the cutoff falls at midnight there.
const isWithinDays = (dateStr: string, days: number) =>
  daysUntil(dateStr, campgroundToday()) <= days;

// A camp opens for sign-up once it has a price (a registration needs one)
// and closes 5 days before it starts.
const isClosed = (c: Camp) =>
  c.prices.length === 0 || isWithinDays(c.startDate, 5);

/** Camps that can still be picked: not chosen yet and open for sign-up. */
export function selectableCampsFor(
  camps: Camp[],
  registrations: { campId: string }[],
): Camp[] {
  return camps.filter(
    (c) => !registrations.some((r) => r.campId === c.id) && !isClosed(c),
  );
}

/** A new draft for the first camp still open, or null if none is. */
export function newRegistration(
  camps: Camp[],
  camper: { id: string; registrations: { campId: string }[] },
): Camper["registrations"][number] | null {
  const camp = selectableCampsFor(camps, camper.registrations)[0];
  const price = camp?.prices[0];
  if (!camp || !price) return null;
  return {
    id: createId(),
    campId: camp.id,
    camperId: camper.id,
    campYear: camp.year,
    status: "draft",
    priceId: price.id,
    numDays: price.isDayPrice ? 1 : undefined,
  };
}

// These default values are used for mapping keys, not runtime defaults
const defaultCamperValues: Camper = {
  id: createId(),
  userId: "",
  firstName: "",
  lastName: "",
  dateOfBirth: "2000-01-01",
  registrations: [],
};

export const OverviewFieldGroup = withFieldGroup({
  defaultValues: defaultCamperValues,
  props: {
    camps: [] as Camp[],
    /** The camp year being registered for, shown on the camp picker. */
    year: 0,
    canRemove: true,
    onRemove: () => {},
  },
  render: ({ group, camps, year, canRemove, onRemove }) => {
    const camper = group.state.values;
    // Registrations here are this year's only; canRemove also covers
    // paid registrations from other years.
    const hasOnlyDrafts =
      canRemove &&
      group.state.values?.registrations.every((r) => r.status === "draft");
    const campLookup = useMemo(
      () =>
        camps.reduce(
          (acc, curr) => {
            acc[curr.id] = curr;
            return acc;
          },
          {} as Record<string, Camp>,
        ),
      [camps],
    );

    const priceLookup = useMemo(
      () =>
        camps.reduce(
          (acc, curr) => {
            curr.prices.forEach((price) => {
              acc[price.id] = price;
            });
            return acc;
          },
          {} as Record<string, Camp["prices"][number]>,
        ),
      [camps],
    );

    const validCamps = camps.filter(
      (c) => !camper?.registrations.some((r) => r.campId === c.id),
    );

    return (
      <FieldSet className="flex flex-col gap-3 w-full min-w-0">
        <div className="flex flex-col md:flex-row gap-3">
          <group.AppField name="firstName">
            {(field) => (
              <Field>
                <FieldLabel>First Name</FieldLabel>
                <field.WithErrors>
                  <field.TextInput />
                </field.WithErrors>
              </Field>
            )}
          </group.AppField>
          <group.AppField name="lastName">
            {(field) => (
              <Field>
                <FieldLabel>Last Name</FieldLabel>
                <field.WithErrors>
                  <div className="flex gap-2">
                    <field.TextInput />

                    {hasOnlyDrafts && (
                      <Dialog>
                        <DialogTrigger asChild>
                          <RemoveButton
                            className="self-end hidden md:flex"
                            tooltip="Delete Camper & Registrations"
                          />
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Delete Camper?</DialogTitle>
                            <DialogDescription>
                              Are you sure you want to delete this camper? You
                              will lose all information for{" "}
                              {camper?.firstName || "this camper"}, including
                              their registrations. This action cannot be undone.
                            </DialogDescription>
                          </DialogHeader>
                          <DialogFooter>
                            <DialogClose asChild>
                              <Button variant="outline">Cancel</Button>
                            </DialogClose>
                            <DialogClose asChild>
                              <Button variant="destructive" onClick={onRemove}>
                                Delete Camper
                              </Button>
                            </DialogClose>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
                  </div>
                </field.WithErrors>
              </Field>
            )}
          </group.AppField>
        </div>
        <group.AppField name="registrations" mode="array">
          {(field) => {
            return (
              <div className="flex flex-col gap-3 md:ml-5">
                <Field>
                  <FieldLabel>{year} registrations</FieldLabel>
                  {field.state.value?.map((reg, j) => {
                    const isDraft = reg.status === "draft";

                    const selectedCamp = campLookup[reg.campId];

                    const priceOptions =
                      selectedCamp?.prices.map((p) => ({
                        value: p.id,
                        name: `${p.name} ($${(p.price / 100).toFixed(2)}${p.isDayPrice ? "/day" : ""})`, // e.g. "Early Bird ($200)"
                      })) || [];

                    const selectedPrice = priceLookup[reg.priceId];
                    const isDayPrice = selectedPrice?.isDayPrice ?? false;

                    const maxDays = selectedCamp
                      ? getDaysBetweenDates(
                          selectedCamp.startDate,
                          selectedCamp.endDate,
                        ) - 1
                      : 0;

                    // Use a stable key to avoid hydration mismatches
                    const stableKey = reg.id || `reg-${j}`;

                    return (
                      <div
                        key={stableKey}
                        className="flex gap-2 items-start justify-between min-w-0 mb-2 p-2 border rounded-md"
                      >
                        <div className="flex gap-2 flex-1 flex-wrap min-w-0">
                          <group.AppField name={`registrations[${j}].campId`}>
                            {(itemField) => {
                              const campOptions = validCamps.map((c) => ({
                                value: c.id,
                                name: `${c.name} (${formatDateRange(c.startDate, c.endDate)})`,
                                disabled: isClosed(c),
                              }));
                              if (itemField.state.value) {
                                const c = campLookup[itemField.state.value];
                                campOptions.unshift({
                                  value: itemField.state.value,
                                  name: c
                                    ? `${c.name} (${formatDateRange(c.startDate, c.endDate)})`
                                    : "Unknown Camp",
                                  disabled: c ? isClosed(c) : true,
                                });
                              }
                              return (
                                <div className="flex-1 min-w-[200px]">
                                  <itemField.Select
                                    className="w-full"
                                    placeholder="Select a camp"
                                    disabled={!isDraft}
                                    options={campOptions}
                                    onValueChange={(v) => {
                                      const defaultPrice =
                                        campLookup[v]?.prices[0];
                                      if (defaultPrice) {
                                        group.setFieldValue(
                                          `registrations[${j}].priceId`,
                                          defaultPrice?.id,
                                        );
                                        group.setFieldValue(
                                          `registrations[${j}].numDays`,
                                          defaultPrice.isDayPrice ? 1 : null,
                                        );
                                      }
                                    }}
                                  />
                                </div>
                              );
                            }}
                          </group.AppField>

                          {/* --- FIELD 2: PRICE SELECTION (Dependent on Camp) --- */}
                          <group.AppField
                            key={reg.campId}
                            name={`registrations[${j}].priceId`}
                          >
                            {(itemField) => (
                              <div className="flex-1 min-w-[200px]">
                                <itemField.Select
                                  className="w-full"
                                  placeholder={
                                    selectedCamp
                                      ? "Select Price"
                                      : "Pick Camp First"
                                  }
                                  onValueChange={(v) => {
                                    const newPrice = priceLookup[v];
                                    if (!newPrice.isDayPrice) {
                                      group.setFieldValue(
                                        `registrations[${j}].numDays`,
                                        null,
                                      );
                                    } else {
                                      group.setFieldValue(
                                        `registrations[${j}].numDays`,
                                        1,
                                      );
                                    }
                                  }}
                                  // Disable if no camp is selected yet
                                  disabled={!isDraft || !selectedCamp}
                                  options={priceOptions}
                                />
                              </div>
                            )}
                          </group.AppField>

                          {/* --- FIELD 3: NUM DAYS (Dependent on Price) --- */}
                          {isDayPrice && (
                            <group.AppField
                              name={`registrations[${j}].numDays`}
                              key={selectedPrice.id}
                            >
                              {(itemField) => (
                                <div className="w-[120px]">
                                  <itemField.Select
                                    placeholder="Days"
                                    className="w-full"
                                    disabled={!isDraft}
                                    isNumber
                                    options={Array.from({
                                      length: maxDays,
                                    }).map((_, dayIndex) => ({
                                      value: `${dayIndex + 1}`,
                                      name: `${dayIndex + 1} Day${dayIndex === 0 ? "" : "s"}`,
                                    }))}
                                  />
                                </div>
                              )}
                            </group.AppField>
                          )}
                        </div>

                        {/* --- ACTIONS --- */}
                        <div className="flex flex-col md:flex-row items-center gap-2 mt-1">
                          <RegistrationBadge status={reg.status ?? "draft"} />
                          {isDraft && (
                            <RemoveButton
                              tooltip="Remove registration"
                              onClick={() => field.removeValue(j)}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </Field>
                {(() => {
                  const next = newRegistration(camps, group.state.values);
                  return (
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        className="w-fit"
                        type="button"
                        disabled={!next}
                        onClick={() => next && field.pushValue(next)}
                      >
                        Add Camp
                      </Button>
                      {!next && (
                        <p className="text-sm text-muted-foreground">
                          {camps.length === 0
                            ? "No camps have been added for this year yet."
                            : "No more camps are open for registration."}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          }}
        </group.AppField>
        <FieldSeparator />
      </FieldSet>
    );
  },
});
