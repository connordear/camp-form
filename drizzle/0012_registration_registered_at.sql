ALTER TABLE "registrations" ADD COLUMN "registered_at" timestamp with time zone;--> statement-breakpoint
-- Backfill. A Stripe payment was the last write to most registered rows, so
-- updated_at is the closest record of when they registered. Refunded rows
-- were last written by the refund, so fall back to when they were created.
UPDATE "registrations" SET "registered_at" = "updated_at" WHERE "status" = 'registered';--> statement-breakpoint
UPDATE "registrations" SET "registered_at" = "createdAt" WHERE "status" = 'refunded';
