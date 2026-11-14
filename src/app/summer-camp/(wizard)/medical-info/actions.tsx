"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/data/db";
import { campers, medicalInfo } from "@/lib/data/schema";
import { getCampersForUser } from "@/lib/services/camper-service";
import { getUpcomingCampYear } from "@/lib/services/home-service";
import {
  type CamperWithMedicalInfo,
  medicalInfoSchema,
  toFormValues,
} from "./schema";

export async function getMedicalInfo(): Promise<CamperWithMedicalInfo[]> {
  const session = await requireAuth();
  const userId = session.user.id;

  const res = await getCampersForUser(userId, true);

  if (!res) return [];

  return res.campers.map((camper: (typeof res.campers)[number]) => {
    const { medicalInfo, ...camperData } = camper;

    return {
      camper: camperData,
      medicalInfo: medicalInfo || null,
    };
  });
}

/**
 * Saves a camper's medical info. Saving counts as confirming the answers
 * for the summer being registered for.
 */
export async function saveMedicalInfo(rawInput: unknown) {
  const session = await requireAuth();
  const userId = session.user.id;

  const data = medicalInfoSchema.parse(rawInput);

  const res = await getCampersForUser(userId, true);
  if (!res?.campers.some((c: { id: string }) => c.id === data.camperId)) {
    throw new Error("Unauthorized");
  }
  const record = { ...data, confirmedForYear: await getUpcomingCampYear() };

  try {
    // Insert, or update the fields if the camper already has a record.
    await db.insert(medicalInfo).values(record).onConflictDoUpdate({
      target: medicalInfo.camperId,
      set: record,
    });
  } catch (error) {
    console.error("Failed to save medical info:", error);
    throw new Error("Database error: Failed to save medical record.");
  }

  // The layout holds the step status marks.
  revalidatePath("/summer-camp", "layout");
  return { success: true };
}

/**
 * "Still correct": confirms a returning camper's saved answers for the
 * summer being registered for, without changing them.
 */
export async function confirmMedicalInfo(camperId: string) {
  const session = await requireAuth();
  const userId = session.user.id;

  const year = await getUpcomingCampYear();
  if (year === null) throw new Error("Registration is not open");

  const camper = await db.query.campers.findFirst({
    where: and(eq(campers.id, camperId), eq(campers.userId, userId)),
    with: { medicalInfo: true },
  });
  if (!camper) throw new Error("Unauthorized");
  // Only complete answers can be confirmed; anything missing needs editing.
  const saved = camper.medicalInfo;
  if (
    !saved ||
    !medicalInfoSchema.safeParse(toFormValues(camperId, saved)).success
  ) {
    throw new Error("These answers need to be completed before confirming");
  }

  await db
    .update(medicalInfo)
    .set({ confirmedForYear: year })
    .where(eq(medicalInfo.camperId, camperId));

  revalidatePath("/summer-camp", "layout");
  return { confirmedForYear: year };
}
