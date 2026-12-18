// sonde_app schema. users/sessions/accounts/verifications/passkeys keep Better Auth's schema; verifications holds passkey
// challenges.
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { uuidv7 } from "./uuidv7";

const id = () => uuid("id").primaryKey().$defaultFn(uuidv7);
const timestamptz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => timestamptz("created_at").notNull().defaultNow();
const updatedAt = () =>
  timestamptz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const userRole = pgEnum("user_role", ["superadmin", "admin", "viewer"]);
// "group" is what the app calls a monitor: never probed, its health comes from the resources (http, tcp, heartbeat) under
// it, one level deep. Every resource belongs to one.
export const monitorType = pgEnum("monitor_type", ["http", "tcp", "heartbeat", "group"]);
export const monitorStatus = pgEnum("monitor_status", ["pending", "up", "down", "paused"]);
export const incidentStatus = pgEnum("incident_status", ["open", "acknowledged", "resolved"]);
export const incidentEventType = pgEnum("incident_event_type", [
  "opened",
  "alert_sent",
  "acknowledged",
  "note",
  "resolved",
]);
export const notificationChannelType = pgEnum("notification_channel_type", [
  "webhook",
  "discord",
  "telegram",
  "smtp",
]);

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: userRole("role").notNull().default("viewer"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamptz("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("idx_sessions_expires_at").on(t.expiresAt)],
);

export const accounts = pgTable("accounts", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  // @tbdhdev/auth-password hash, or a Better Auth one until its next sign-in (apps/web/src/lib/password.ts). Never
  // returned from a procedure.
  password: text("password"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamptz("access_token_expires_at"),
  refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
  scope: text("scope"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verifications = pgTable("verifications", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamptz("expires_at").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// WebAuthn credentials (@tbdhdev/auth-passkey builds the rows). public_key is its base64url COSE key.
export const passkeys = pgTable(
  "passkeys",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    credentialID: text("credential_id").notNull().unique(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type", { enum: ["singleDevice", "multiDevice"] }).notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    aaguid: text("aaguid"),
    createdAt: createdAt(),
  },
  (t) => [index("idx_passkeys_user_id").on(t.userId)],
);

export const instanceSettings = pgTable(
  "instance_settings",
  {
    id: integer("id").primaryKey().default(1),
    setupCompleted: boolean("setup_completed").notNull().default(false),
    appName: text("app_name").notNull().default("Sonde"),
    defaultTimezone: text("default_timezone").notNull().default("UTC"),
    retentionDays: integer("retention_days").notNull().default(180),
    updatedAt: updatedAt(),
  },
  (t) => [check("instance_settings_singleton", sql`${t.id} = 1`)],
);

export const monitors = pgTable(
  "monitors",
  {
    id: id(),
    name: text("name").notNull(),
    type: monitorType("type").notNull(),
    targetUrl: text("target_url"),
    method: text("method").notNull().default("GET"),
    // AES-256-GCM ciphertext (APP_ENCRYPTION_KEY), never plaintext.
    headersEncrypted: text("headers_encrypted"),
    body: text("body"),
    // Comma-separated codes and ranges, e.g. "200-299,301".
    expectedStatusCodes: text("expected_status_codes").notNull().default("200-299"),
    keyword: text("keyword"),
    intervalSeconds: integer("interval_seconds").notNull().default(300),
    timeoutMs: integer("timeout_ms").notNull().default(10000),
    retryCount: integer("retry_count").notNull().default(2),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    checkSsl: boolean("check_ssl").notNull().default(false),
    // Days before certificate expiry to warn at, e.g. {14,7}. Each one alerts once per certificate.
    sslAlertThresholdDays: integer("ssl_alert_threshold_days").array().notNull().default(sql`'{14,7}'::integer[]`),
    sslAlertLastSentAt: timestamptz("ssl_alert_last_sent_at"),
    // Tightest threshold already alerted for the current certificate; cleared when a renewed one is back above it.
    sslAlertLastThresholdDays: integer("ssl_alert_last_threshold_days"),
    // When the target's certificate expires, from the last check that read one. Null off https and before then.
    sslExpiresAt: timestamptz("ssl_expires_at"),
    status: monitorStatus("status").notNull().default("pending"),
    nextCheckAt: timestamptz("next_check_at"),
    lastCheckedAt: timestamptz("last_checked_at"),
    lastHeartbeatAt: timestamptz("last_heartbeat_at"),
    heartbeatToken: text("heartbeat_token"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    // Public status and uptime badges at /api/badge/<id>/*. Off, those answer 404 like an unknown monitor.
    badgeEnabled: boolean("badge_enabled").notNull().default(false),
    // The monitor (group) a resource belongs to; null for monitors. Deleting a monitor deletes its resources.
    parentId: uuid("parent_id").references((): AnyPgColumn => monitors.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("idx_monitors_next_check")
      .on(t.nextCheckAt)
      .where(sql`${t.status} != 'paused' AND ${t.type} != 'heartbeat'`),
    uniqueIndex("idx_monitors_heartbeat_token")
      .on(t.heartbeatToken)
      .where(sql`${t.heartbeatToken} IS NOT NULL`),
    index("idx_monitors_tags_gin").using("gin", t.tags),
    index("idx_monitors_parent").on(t.parentId),
  ],
);

export const incidents = pgTable(
  "incidents",
  {
    id: id(),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    status: incidentStatus("status").notNull().default("open"),
    startedAt: timestamptz("started_at").notNull().defaultNow(),
    resolvedAt: timestamptz("resolved_at"),
    durationSeconds: integer("duration_seconds"),
    causeSummary: text("cause_summary"),
    lastStatusCode: integer("last_status_code"),
    acknowledgedBy: uuid("acknowledged_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    // At most one unresolved incident per monitor, whatever the concurrency.
    uniqueIndex("idx_incidents_one_open_per_monitor")
      .on(t.monitorId)
      .where(sql`${t.status} != 'resolved'`),
    index("idx_incidents_monitor_started").on(t.monitorId, t.startedAt.desc()),
  ],
);

export const incidentEvents = pgTable("incident_events", {
  id: id(),
  incidentId: uuid("incident_id")
    .notNull()
    .references(() => incidents.id, { onDelete: "cascade" }),
  type: incidentEventType("type").notNull(),
  message: text("message"),
  metadataJson: jsonb("metadata_json"),
  createdAt: createdAt(),
});

export const notificationChannels = pgTable("notification_channels", {
  id: id(),
  name: text("name").notNull(),
  type: notificationChannelType("type").notNull(),
  // AES-256-GCM ciphertext of the channel config (webhook URL, bot token, SMTP credentials).
  configEncrypted: text("config_encrypted").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  createdAt: createdAt(),
});

export const monitorNotificationChannels = pgTable(
  "monitor_notification_channels",
  {
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    channelId: uuid("channel_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.monitorId, t.channelId] }),
    // Explicit name: the generated one exceeds Postgres' 63-char limit and would be truncated.
    foreignKey({
      name: "monitor_notification_channels_channel_id_fk",
      columns: [t.channelId],
      foreignColumns: [notificationChannels.id],
    }).onDelete("cascade"),
  ],
);

// Public status pages. Unpublished pages are visible to signed-in users only.
export const statusPages = pgTable("status_pages", {
  id: id(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// The monitors a status page shows, under a public name (internal monitor names never leave the dashboard).
export const statusPageMonitors = pgTable(
  "status_page_monitors",
  {
    statusPageId: uuid("status_page_id")
      .notNull()
      .references(() => statusPages.id, { onDelete: "cascade" }),
    monitorId: uuid("monitor_id")
      .notNull()
      .references(() => monitors.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [primaryKey({ columns: [t.statusPageId, t.monitorId] })],
);
