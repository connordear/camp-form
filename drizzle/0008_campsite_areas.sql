ALTER TABLE "booking_nights" ADD COLUMN "slot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_nights" DROP CONSTRAINT "booking_nights_site_id_night_pk";--> statement-breakpoint
ALTER TABLE "booking_nights" ADD CONSTRAINT "booking_nights_site_id_night_slot_pk" PRIMARY KEY("site_id","night","slot");--> statement-breakpoint
ALTER TABLE "campsites" ADD COLUMN "kind" text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE "campsites" ADD COLUMN "capacity" integer DEFAULT 1 NOT NULL;
