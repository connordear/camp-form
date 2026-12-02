"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/data/db";
import { registrationDetails, registrations } from "@/lib/data/schema";
import { getUpcomingCampYear } from "@/lib/services/home-service";
import { getRegistrationDetailsForUser } from "@/lib/services/registration-service";
import {
  insertRegistrationDetailSchema,
  type RegistrationDetail,
  type RegistrationDetailFormValues,
} from "./schema";

/** This year's registrations; past years are read-only and shown on the hub. */
export async function getRegistrations(
  year: number,
): Promise<RegistrationDetail[]> {
  const session = await requireAuth();
  const userId = session.user.id;

  const res = await getRegistrationDetailsForUser(userId, year);

  const regs =
    res?.campers.flatMap(
      (c: { registrations: RegistrationDetail[] }) => c.registrations,
    ) ?? [];
  return regs;
}

export async function saveRegistrationDetails(
  data: RegistrationDetailFormValues,
) {
  const session = await requireAuth();
  const userId = session.user.id;

  const validatedData = insertRegistrationDetailSchema.parse(data);

  // Verify ownership - check the registration belongs to a camper owned by this user
  const registration = await db.query.registrations.findFirst({
    where: eq(registrations.id, validatedData.registrationId),
    with: {
      camper: {
        with: {
          user: true,
        },
      },
    },
  });

  if (!registration || registration.camper?.user?.id !== userId) {
    throw new Error("Unable to save data for that registration");
  }
  // A past year's signature stays as it was signed.
  if (registration.campYear !== (await getUpcomingCampYear())) {
    throw new Error("That registration is no longer open for changes");
  }

  const { registrationId, ...detailsPayload } = validatedData;

  const [savedDetails] = await db
    .insert(registrationDetails)
    .values(validatedData)
    .onConflictDoUpdate({
      target: registrationDetails.registrationId,
      set: detailsPayload,
    })
    .returning();

  revalidatePath("/summer-camp", "layout");
  return savedDetails;
}
