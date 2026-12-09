ALTER TYPE "public"."monitor_type" ADD VALUE 'group';--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "monitors" ADD CONSTRAINT "monitors_parent_id_monitors_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."monitors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_monitors_parent" ON "monitors" USING btree ("parent_id");