import { ORPCError } from "@orpc/server";
import { db, passkeys } from "@sonde/db";
import { logger } from "@sonde/shared/logger";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

// Only the caller's own passkeys: another user's id is NOT_FOUND.
export const remove = authedProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input, context }) => {
  const userId = context.session.user.id;
  const [row] = await db
    .delete(passkeys)
    .where(and(eq(passkeys.id, input.id), eq(passkeys.userId, userId)))
    .returning({ id: passkeys.id });

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  logger.info({ userId, passkeyId: row.id }, "passkey removed");

  return { id: row.id };
});
