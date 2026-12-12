import { db, sessions } from "@sonde/db";
import { and, desc, eq, gt } from "drizzle-orm";
import { authedProcedure } from "../../procedures";

// The caller's live sessions, this one first. Never the token hash.
export const listSessions = authedProcedure.handler(async ({ context }) => {
  const { id: currentId, user } = context.session;
  const rows = await db
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      ipAddress: sessions.ipAddress,
      createdAt: sessions.createdAt,
      // Bumped when an active session is extended, so accurate to about a day.
      lastActiveAt: sessions.updatedAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.updatedAt));

  return rows
    .map((row) => ({ ...row, current: row.id === currentId }))
    .sort((a, b) => Number(b.current) - Number(a.current));
});
