// Daily cleanup: purge expired sessions.
import { db, sessions } from "@sonde/db";
import { logger } from "@sonde/shared/logger";
import { lt } from "drizzle-orm";

export async function cleanupExpiredSessions() {
  const deleted = await db.delete(sessions).where(lt(sessions.expiresAt, new Date())).returning({ id: sessions.id });

  logger.info({ count: deleted.length }, "expired sessions purged");
}
