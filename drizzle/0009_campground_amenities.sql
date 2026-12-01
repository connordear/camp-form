CREATE TABLE "campground_amenities" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"label" text,
	"map_x" real NOT NULL,
	"map_y" real NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
