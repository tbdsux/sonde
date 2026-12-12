import { ORPCError } from "@orpc/server";
import { db, users } from "@sonde/db";
import { updateProfileInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { eq } from "drizzle-orm";
import { authedProcedure } from "../../procedures";

// No re-authentication for the email: nothing (password reset or the like) is sent to it.
export const updateProfile = authedProcedure.input(updateProfileInputSchema).handler(async ({ input, context }) => {
  const { user } = context.session;
  const email = input.email.toLowerCase();

  try {
    await db.update(users).set({ name: input.name, email }).where(eq(users.id, user.id));
  } catch (error) {
    // Postgres unique_violation, wrapped by Drizzle in `cause`.
    const cause = error instanceof Error && error.cause ? error.cause : error;

    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "23505") {
      throw new ORPCError("CONFLICT", { message: "Another account already uses this email" });
    }

    throw error;
  }

  if (email !== user.email) {
    logger.info({ userId: user.id, from: user.email, to: email }, "email changed");
  }

  return { name: input.name, email };
});
