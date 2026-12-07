ALTER TABLE "registrations" ADD COLUMN "paid_offline" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "amount_owing" integer;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "admin_notes" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "registered_by" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_registered_by_user_id_fk" FOREIGN KEY ("registered_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;