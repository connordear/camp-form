"use server";

import { revalidatePath } from "next/cache";
import {
  adminOnlyAction,
  adminPanelAction,
  getSession,
} from "@/lib/auth-helpers";
import {
  type AdminDraft,
  deleteEndedDraftsForYear,
  getDraftsForYear,
  registerDraftManually,
} from "@/lib/services/draft-admin-service";

export const getDraftsForAdmin = adminPanelAction(
  async (year: number): Promise<AdminDraft[]> => getDraftsForYear(year),
);

export const deleteEndedDrafts = adminOnlyAction(
  async (year: number): Promise<{ deleted: number }> => {
    const deleted = await deleteEndedDraftsForYear(year);
    revalidatePath("/admin");
    return { deleted };
  },
);

export const registerManually = adminOnlyAction(
  async (params: {
    registrationId: string;
    amountReceived: number;
    amountOwing: number;
    note: string;
  }): Promise<{ success: true }> => {
    for (const [label, value] of [
      ["Amount received", params.amountReceived],
      ["Amount owing", params.amountOwing],
    ] as const) {
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`${label} must be zero or more.`);
      }
    }
    const session = await getSession();
    if (!session) throw new Error("Unauthorized");

    await registerDraftManually({ ...params, adminUserId: session.user.id });
    revalidatePath("/admin");
    return { success: true };
  },
);
