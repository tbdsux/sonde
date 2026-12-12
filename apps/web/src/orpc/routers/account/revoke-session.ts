import { ORPCError } from "@orpc/server";
import { db, sessions } from "@sonde/db";
import { logger } from "@sonde/shared/logger";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

// Signs out one of the caller's other sessions. Another user's id is NOT_FOUND.
export const revokeSession = authedProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input, context }) => {
  const { id: currentId, user } = context.session;

  // Logging out also clears the cookie; this would leave a dead one behind.
  if (input.id === currentId) {
    throw new ORPCError("BAD_REQUEST", { message: "Use Log out to end this session" });
  }

  const [row] = await db
    .delete(sessions)
    .where(and(eq(sessions.id, input.id), eq(sessions.userId, user.id)))
    .returning({ id: sessions.id });

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  logger.info({ userId: user.id, sessionId: row.id }, "session revoked");

  return { id: row.id };
});
