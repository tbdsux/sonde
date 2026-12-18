ALTER TABLE "monitors" DROP CONSTRAINT "monitors_parent_id_monitors_id_fk";
--> statement-breakpoint
ALTER TABLE "monitors" ADD CONSTRAINT "monitors_parent_id_monitors_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."monitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Every resource now belongs to a monitor: wrap each standalone one in a monitor with its name and tags. PL/pgSQL plans
-- the WITH only when it runs, so a fresh install (no rows) never uses 'group' in the transaction that added it (0003).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM monitors WHERE parent_id IS NULL AND type::text <> 'group') THEN
    WITH standalone AS (
      SELECT id, gen_random_uuid() AS monitor_id, name, tags, created_by, created_at
      FROM monitors
      WHERE parent_id IS NULL AND type <> 'group'
    ), wrapped AS (
      INSERT INTO monitors (id, name, type, tags, created_by, created_at)
      SELECT monitor_id, name, 'group', tags, created_by, created_at FROM standalone
    )
    UPDATE monitors SET parent_id = standalone.monitor_id FROM standalone WHERE monitors.id = standalone.id;
  END IF;
END $$;
