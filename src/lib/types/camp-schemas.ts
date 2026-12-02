import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { campYearPrices, campYears } from "@/lib/data/schema";

// Camp schemas - use simple zod schemas for form validation
export const campInsertSchema = z.object({
  name: z.string().min(1, "Camp name is required"),
  description: z.string().nullable(),
});

export const campUpdateSchema = campInsertSchema.extend({
  id: z.string().min(1, "Camp ID is required"),
});

export type CampInsertForm = z.infer<typeof campInsertSchema>;
export type CampUpdateForm = z.infer<typeof campUpdateSchema>;

/**
 * A camp year's camps start in that year, and end in it or, for a camp that
 * runs over New Year, in the January after. Registration moves on to next
 * summer once every camp in the current year has ended, so a 2026 camp dated
 * well into 2027 would hold registration on 2026. Dates are "yyyy-MM-dd".
 * Empty dates are left to the required-field messages.
 */
function checkCampDates(
  value: { year: number; startDate: string; endDate: string },
  ctx: z.RefinementCtx,
) {
  const { year, startDate, endDate } = value;
  if (startDate && !startDate.startsWith(`${year}-`)) {
    ctx.addIssue({
      code: "custom",
      path: ["startDate"],
      message: `Camp must start in ${year}`,
    });
  }
  if (
    endDate &&
    !endDate.startsWith(`${year}-`) &&
    !endDate.startsWith(`${year + 1}-01-`)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: `Camp must end in ${year} or January ${year + 1}`,
    });
  }
  if (startDate && endDate && endDate < startDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date must be on or after the start date",
    });
  }
}

// CampYear schemas
export const campYearInsertSchema = createInsertSchema(campYears, {
  year: (schema) => schema.min(2000, "Year must be 2000 or later"),
  capacity: (schema) =>
    schema.min(0, "Capacity must be 0 or greater").nullable(),
  startDate: (schema) => schema.min(1, "Start date is required"),
  endDate: (schema) => schema.min(1, "End date is required"),
})
  .pick({
    year: true,
    campId: true,
    capacity: true,
    startDate: true,
    endDate: true,
  })
  .superRefine(checkCampDates);

export const campYearUpdateSchema = campYearInsertSchema;

export type CampYearInsertForm = z.infer<typeof campYearInsertSchema>;
export type CampYearUpdateForm = z.infer<typeof campYearUpdateSchema>;

// Combined schema for creating a new camp with its first year. Left
// unrefined so it can be extended; the exported schemas below add the date
// check.
const createCampWithYearBaseSchema = campInsertSchema.extend({
  year: z.number().min(2000, "Year must be 2000 or later"),
  capacity: z.number().min(0, "Capacity must be 0 or greater").nullable(),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
});

export const createCampWithYearSchema =
  createCampWithYearBaseSchema.superRefine(checkCampDates);

export type CreateCampWithYearForm = z.infer<typeof createCampWithYearSchema>;

// CampYearPrice schemas
export const campYearPriceInsertSchema = createInsertSchema(campYearPrices, {
  name: (schema) => schema.min(1, "Price name is required"),
  price: (schema) => schema.min(0, "Price must be 0 or greater"),
}).pick({
  name: true,
  campId: true,
  year: true,
  price: true,
  isDayPrice: true,
});

export const campYearPriceUpdateSchema = campYearPriceInsertSchema.extend({
  id: z.string().min(1, "Price ID is required"),
});

export type CampYearPriceInsertForm = z.infer<typeof campYearPriceInsertSchema>;
export type CampYearPriceUpdateForm = z.infer<typeof campYearPriceUpdateSchema>;

// Schema for price entry in forms (without campId/year which are set from context)
export const priceEntrySchema = z.object({
  id: z.string().optional(), // Optional for new prices
  name: z.string().min(1, "Price name is required"),
  price: z.number().min(0, "Price must be 0 or greater"),
  isDayPrice: z.boolean(),
});

export type PriceEntry = z.infer<typeof priceEntrySchema>;

// Updated schema for creating a new camp with its first year AND prices
export const createCampWithYearAndPricesSchema = createCampWithYearBaseSchema
  .extend({
    prices: z.array(priceEntrySchema).min(1, "At least one price is required"),
  })
  .superRefine(checkCampDates);

export type CreateCampWithYearAndPricesForm = z.infer<
  typeof createCampWithYearAndPricesSchema
>;

// Schema for batch updating prices for a camp year
export const batchUpdatePricesSchema = z.object({
  campId: z.string().min(1, "Camp ID is required"),
  year: z.number().min(2000, "Year must be 2000 or later"),
  prices: z.array(priceEntrySchema).min(1, "At least one price is required"),
});

export type BatchUpdatePricesForm = z.infer<typeof batchUpdatePricesSchema>;
