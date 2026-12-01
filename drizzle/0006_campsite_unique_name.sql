-- Sites that already share a name (ignoring case and surrounding spaces) would
-- make the unique index fail. The oldest keeps its name; the others get the
-- lowest " (2)", " (3)" suffix that no other site uses, for an admin to rename.
DO $$
DECLARE
	dup record;
	n integer;
	candidate text;
BEGIN
	FOR dup IN
		SELECT d."id", d."name"
		FROM (
			SELECT "id", "name", "createdAt", row_number() OVER (
				PARTITION BY lower(trim("name")) ORDER BY "createdAt", "id"
			) AS rn
			FROM "campsites"
		) AS d
		WHERE d.rn > 1
		ORDER BY d."createdAt", d."id"
	LOOP
		n := 2;
		LOOP
			candidate := trim(dup."name") || ' (' || n || ')';
			EXIT WHEN NOT EXISTS (
				SELECT 1 FROM "campsites" WHERE lower(trim("name")) = lower(candidate)
			);
			n := n + 1;
		END LOOP;
		UPDATE "campsites" SET "name" = candidate WHERE "id" = dup."id";
	END LOOP;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "campsites_name_unique" ON "campsites" USING btree (lower(trim("name")));
