-- Alert channels move from resources to their monitor: each monitor gets every channel any of its resources had.
INSERT INTO "monitor_notification_channels" ("monitor_id", "channel_id")
SELECT "monitors"."parent_id", "links"."channel_id"
FROM "monitor_notification_channels" AS "links"
JOIN "monitors" ON "monitors"."id" = "links"."monitor_id"
WHERE "monitors"."parent_id" IS NOT NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DELETE FROM "monitor_notification_channels" AS "links"
USING "monitors"
WHERE "monitors"."id" = "links"."monitor_id" AND "monitors"."parent_id" IS NOT NULL;
