// Daily cleanup: purge expired sessions and passkey challenges.
import { db, sessions, verifications } from "@sonde/db";
import { logger } from "@sonde/shared/logger";
import { lt } from "drizzle-orm";

export async function cleanupExpired() {
  const now = new Date();
  const deleted = await db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id });
  const challenges = await db.delete(verifications).where(lt(verifications.expiresAt, now)).returning({ id: verifications.id });

  logger.info({ sessions: deleted.length, challenges: challenges.length }, "expired sessions and challenges purged");
}
