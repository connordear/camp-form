import { and, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/data/db";
import { campers, registrations } from "@/lib/data/schema";
import { getUpcomingCampYear } from "./home-service";

export type RegistrationContext = {
  userId: string;
  /** The summer the wizard registers for; null while registration is closed. */
  year: number | null;
  /**
   * Campers with a draft or paid registration that year. The later wizard
   * steps only show these campers, so someone who came last summer but not
   * this one gets no forms to fill in.
   */
  attendingCamperIds: string[];
};

/**
 * The year and campers every wizard page works with. Cached for the request,
 * so the layout and the page share one lookup.
 */
export const getRegistrationContext = cache(
  async (): Promise<RegistrationContext> => {
    const session = await requireAuth();
    const userId = session.user.id;
    const year = await getUpcomingCampYear();
    if (year === null) return { userId, year, attendingCamperIds: [] };

    const rows = await db
      .selectDistinct({ id: campers.id })
      .from(campers)
      .innerJoin(registrations, eq(registrations.camperId, campers.id))
      .where(
        and(
          eq(campers.userId, userId),
          eq(registrations.campYear, year),
          inArray(registrations.status, ["draft", "registered"]),
        ),
      );
    return { userId, year, attendingCamperIds: rows.map((r) => r.id) };
  },
);
