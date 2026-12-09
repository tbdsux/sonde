-- Hand-edited: int -> int[] needs the old default dropped first and an explicit USING cast.
ALTER TABLE "monitors" ALTER COLUMN "ssl_alert_threshold_days" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "monitors" ALTER COLUMN "ssl_alert_threshold_days" SET DATA TYPE integer[] USING ARRAY["ssl_alert_threshold_days"];--> statement-breakpoint
ALTER TABLE "monitors" ALTER COLUMN "ssl_alert_threshold_days" SET DEFAULT '{14,7}'::integer[];--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "ssl_alert_last_threshold_days" integer;
