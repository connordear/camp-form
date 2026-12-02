"use client";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CollapsibleFormCard,
  type CollapsibleFormCardRef,
} from "@/components/forms/collapsible-form-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardContent, CardFooter } from "@/components/ui/card";
import { Field, FieldSet } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useAppForm } from "@/hooks/use-camp-form";
import { useFormRegistry } from "@/hooks/use-form-registry";
import { OTC_MEDICATIONS_LIST } from "@/lib/data/schema";
import { medicalAnchor } from "@/lib/registration-steps";
import { confirmMedicalInfo, saveMedicalInfo } from "./actions";
import {
  type CamperWithMedicalInfo,
  medicalInfoSchema,
  toFormValues,
} from "./schema";

// Assuming you have a type for the Camper that includes the medical info relation
type MedicalInfoFieldProps = {
  data: CamperWithMedicalInfo;
  /**
   * The camp year being registered for, or null while registration is
   * closed, when there is nothing to re-confirm for.
   */
  year: number | null;
};

export default function MedicalInfoField({
  data,
  year,
}: MedicalInfoFieldProps) {
  const { camper, medicalInfo } = data;

  // Answers from a past summer are shown read-only until the parent says
  // they're still correct, or edits and saves them.
  const savedIsComplete = useMemo(
    () =>
      medicalInfo !== null &&
      medicalInfoSchema.safeParse(toFormValues(camper.id, medicalInfo)).success,
    [camper.id, medicalInfo],
  );
  const [confirmedYear, setConfirmedYear] = useState(
    medicalInfo?.confirmedForYear ?? null,
  );
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const needsConfirming =
    year !== null && savedIsComplete && confirmedYear !== year;
  const reviewing = needsConfirming && !editing;

  const form = useAppForm({
    defaultValues: toFormValues(camper.id, medicalInfo),
    validators: {
      onSubmit: medicalInfoSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      // 1. Submit to Server Action
      const toastId = toast.loading("Saving medical info...");
      try {
        await saveMedicalInfo(value);
        setConfirmedYear(year);
        setEditing(false);

        // 2. User Feedback
        toast.success(`Saved info for ${data.camper.firstName}`, {
          id: toastId, // This replaces the loading spinner with a checkmark
        });
        // Reset form with current values to update baseline and clear isDirty
        formApi.reset(value);
      } catch (err) {
        toast.error("Failed to save changes", {
          id: toastId,
        });
        console.error(err);
      }
    },
  });

  const cardRef = useRef<CollapsibleFormCardRef>(null);

  useFormRegistry({
    formApi: form,
    cardRef,
    validate: async () => {
      // Save & Continue stops here until the answers are confirmed.
      if (reviewing) return false;
      await form.validate("submit");
      return form.state.isValid;
    },
    save: async () => {
      // Unchanged and already confirmed: nothing to save. Unchanged but
      // opened with Edit: saving confirms them for this year.
      if (form.state.isDefaultValue && !needsConfirming) return true;
      await form.handleSubmit();
      return form.state.isSubmitted && !form.state.errors.length;
    },
  });

  async function confirm() {
    setConfirming(true);
    const toastId = toast.loading("Confirming medical info...");
    try {
      const { confirmedForYear } = await confirmMedicalInfo(camper.id);
      setConfirmedYear(confirmedForYear);
      toast.success(`Confirmed info for ${camper.firstName}`, { id: toastId });
    } catch (err) {
      toast.error("Couldn't confirm. Please check the answers and save.", {
        id: toastId,
      });
      console.error(err);
      setEditing(true);
    } finally {
      setConfirming(false);
    }
  }

  const title = `Medical Info - ${camper.firstName} ${camper.lastName}`;

  return (
    <form.AppForm>
      <form.Subscribe
        selector={(state) => ({
          isDefaultValue: state.isDefaultValue,
          isDirty: state.isDirty,
          values: state.values,
        })}
      >
        {({ isDefaultValue, isDirty, values }) => {
          const isComplete =
            isDefaultValue &&
            !needsConfirming &&
            medicalInfoSchema.safeParse(values).success;

          return (
            <CollapsibleFormCard
              ref={cardRef}
              anchorId={medicalAnchor(camper.id)}
              title={title}
              statusBadge={
                needsConfirming && isDefaultValue ? (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                  >
                    REVIEW FOR {year}
                  </Badge>
                ) : (
                  <form.StatusBadge schema={medicalInfoSchema} />
                )
              }
              isComplete={isComplete}
              isDirty={isDirty}
              maxWidth="max-w-2xl"
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  form.handleSubmit();
                }}
                className="flex flex-col gap-3"
              >
                <CardContent>
                  {reviewing && (
                    <p className="mb-6 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                      These are the answers saved for {camper.firstName} in an
                      earlier year. Please check they are still correct for{" "}
                      {year} camps.
                    </p>
                  )}
                  <FieldSet
                    name="medical-info"
                    disabled={reviewing}
                    className="w-full min-w-0 grid gap-6"
                  >
                    {/* --- SECTION 1: BASIC CONTACT --- */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <form.AppField name="healthCareNumber">
                        {(field) => (
                          <Field>
                            <field.Label>Health Care Number</field.Label>
                            <field.WithErrors>
                              <field.TextInput placeholder="XXXXX-XXXX" />
                            </field.WithErrors>
                          </Field>
                        )}
                      </form.AppField>
                      <form.AppField name="familyDoctor">
                        {(field) => (
                          <Field>
                            <field.Label>Family Doctor</field.Label>
                            <field.WithErrors>
                              <field.TextInput />
                            </field.WithErrors>
                          </Field>
                        )}
                      </form.AppField>
                      <form.AppField name="doctorPhone">
                        {(field) => (
                          <Field>
                            <field.Label>Doctor Phone</field.Label>
                            <field.WithErrors>
                              <field.TextInput type="tel" />
                            </field.WithErrors>
                          </Field>
                        )}
                      </form.AppField>
                    </div>

                    {/* --- SECTION 2: CONDITIONAL QUESTIONS --- */}

                    {/* ALLERGIES */}
                    <form.AppField name="hasAllergies">
                      {(field) => (
                        <div className="space-y-3 p-4 border rounded-md">
                          <div className="flex items-center justify-between gap-4">
                            <label
                              htmlFor={`alg-${camper.id}`}
                              className="font-medium text-sm"
                            >
                              Does {camper.firstName} have any allergies?
                            </label>
                            <div className="flex items-center gap-2 text-sm">
                              <Switch
                                id={`alg-${camper.id}`}
                                checked={field.state.value}
                                onCheckedChange={field.handleChange}
                              />
                              <span className="font-medium w-7">
                                {field.state.value ? "Yes" : "No"}
                              </span>
                            </div>
                          </div>

                          {field.state.value && (
                            <form.AppField name="allergiesDetails">
                              {(subField) => (
                                <Field>
                                  <subField.Label>
                                    Please list all allergies
                                  </subField.Label>
                                  <subField.WithErrors>
                                    <subField.TextArea />
                                  </subField.WithErrors>
                                </Field>
                              )}
                            </form.AppField>
                          )}
                        </div>
                      )}
                    </form.AppField>

                    {/* MEDICATIONS */}
                    <form.AppField name="hasMedicationsAtCamp">
                      {(field) => (
                        <div className="space-y-3 p-4 border rounded-md">
                          <div className="flex items-center justify-between gap-4">
                            <label
                              htmlFor={`meds-${camper.id}`}
                              className="font-medium text-sm"
                            >
                              Will {camper.firstName} take medications at camp?
                            </label>
                            <div className="flex items-center gap-2 text-sm">
                              <Switch
                                id={`meds-${camper.id}`}
                                checked={field.state.value}
                                onCheckedChange={field.handleChange}
                              />
                              <span className="font-medium w-7">
                                {field.state.value ? "Yes" : "No"}
                              </span>
                            </div>
                          </div>

                          {field.state.value && (
                            <form.AppField name="medicationsAtCampDetails">
                              {(subField) => (
                                <Field>
                                  <subField.Label>
                                    List medications & dosage
                                  </subField.Label>
                                  <subField.WithErrors>
                                    <subField.TextArea />
                                  </subField.WithErrors>
                                </Field>
                              )}
                            </form.AppField>
                          )}
                        </div>
                      )}
                    </form.AppField>

                    {/* MEDICAL CONDITIONS */}
                    <form.AppField name="hasMedicalConditions">
                      {(field) => (
                        <div className="space-y-3 p-4 border rounded-md">
                          <div className="flex items-center justify-between gap-4">
                            <label
                              htmlFor={`cond-${camper.id}`}
                              className="font-medium text-sm"
                            >
                              Any other medical conditions? (e.g. ADHD,
                              Sleepwalking)
                            </label>
                            <div className="flex items-center gap-2 text-sm">
                              <Switch
                                id={`cond-${camper.id}`}
                                checked={field.state.value}
                                onCheckedChange={field.handleChange}
                              />
                              <span className="font-medium w-7">
                                {field.state.value ? "Yes" : "No"}
                              </span>
                            </div>
                          </div>

                          {field.state.value && (
                            <form.AppField name="medicalConditionsDetails">
                              {(subField) => (
                                <Field>
                                  <subField.Label>
                                    Please describe
                                  </subField.Label>
                                  <subField.WithErrors>
                                    <subField.TextArea />
                                  </subField.WithErrors>
                                </Field>
                              )}
                            </form.AppField>
                          )}
                        </div>
                      )}
                    </form.AppField>

                    {/* --- SECTION 3: OTC MEDICATIONS --- */}
                    <form.AppField name="otcPermissions">
                      {(field) => {
                        const allSelected =
                          field.state.value.length ===
                          OTC_MEDICATIONS_LIST.length;
                        return (
                          <div className="border rounded-md p-4">
                            <field.Label className="mb-2 block">
                              Allowed Over-the-Counter Medications
                            </field.Label>
                            <p className="text-xs text-muted-foreground mb-4">
                              Check all that the camp nurse is allowed to
                              administer.
                            </p>
                            <label className="flex items-center gap-2 text-sm font-medium mb-3 pb-3 border-b">
                              <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={(e) => {
                                  field.handleChange(
                                    e.target.checked
                                      ? [...OTC_MEDICATIONS_LIST]
                                      : [],
                                  );
                                }}
                                className="rounded border-gray-300"
                              />
                              Allow All
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {OTC_MEDICATIONS_LIST.map((med) => (
                                <label
                                  key={med}
                                  className="flex items-center gap-2 text-sm"
                                >
                                  <input
                                    type="checkbox"
                                    checked={field.state.value.includes(med)}
                                    onChange={(e) => {
                                      const isChecked = e.target.checked;
                                      const current = field.state.value;
                                      field.handleChange(
                                        isChecked
                                          ? [...current, med]
                                          : current.filter((m) => m !== med),
                                      );
                                    }}
                                    className="rounded border-gray-300"
                                  />
                                  {med}
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      }}
                    </form.AppField>
                  </FieldSet>
                </CardContent>

                <CardFooter className="flex flex-wrap gap-3">
                  {reviewing ? (
                    <>
                      <Button
                        type="button"
                        disabled={confirming}
                        onClick={confirm}
                      >
                        Still correct
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setEditing(true)}
                      >
                        Edit
                      </Button>
                    </>
                  ) : (
                    <form.SubmitButton
                      name="Save Medical Info"
                      onClick={() => form.handleSubmit()}
                    >
                      Save Medical Info
                    </form.SubmitButton>
                  )}
                </CardFooter>
              </form>
            </CollapsibleFormCard>
          );
        }}
      </form.Subscribe>
    </form.AppForm>
  );
}
