import { db, sessions } from "@sonde/db";
import { logger } from "@sonde/shared/logger";
import { and, eq, ne } from "drizzle-orm";
import { authedProcedure } from "../../procedures";

export const revokeOtherSessions = authedProcedure.handler(async ({ context }) => {
  const { id: currentId, user } = context.session;
  const deleted = await db
    .delete(sessions)
    .where(and(eq(sessions.userId, user.id), ne(sessions.id, currentId)))
    .returning({ id: sessions.id });

  logger.info({ userId: user.id, count: deleted.length }, "other sessions revoked");

  return { count: deleted.length };
});
