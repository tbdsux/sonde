import { ORPCError } from "@orpc/server";
import { accounts, db, instanceSettings, users, uuidv7 } from "@sonde/db";
import { setupAdminInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { count, eq } from "drizzle-orm";
import { createSession } from "~/lib/auth";
import { hashPassword } from "~/lib/password";
import { publicProcedure } from "../../procedures";

// First-run superadmin creation: race-safe under the instance_settings row lock.
export const setupAdmin = publicProcedure.input(setupAdminInputSchema).handler(async ({ input, context }) => {
  // Cheap refusal first: otherwise anyone could keep the server busy hashing passwords after setup.
  const current = await db.query.instanceSettings.findFirst({ columns: { setupCompleted: true } });

  if (current?.setupCompleted !== false) {
    throw new ORPCError("FORBIDDEN", { message: "Setup is already complete" });
  }

  const email = input.email.toLowerCase();
  // Hash outside the transaction so the row lock is held briefly.
  const passwordHash = await hashPassword(input.password);
  const userId = uuidv7();

  await db.transaction(async (tx) => {
    const [settings] = await tx
      .select({ setupCompleted: instanceSettings.setupCompleted })
      .from(instanceSettings)
      .where(eq(instanceSettings.id, 1))
      .for("update");
    const [existingUsers] = await tx.select({ count: count() }).from(users);

    if (!settings || settings.setupCompleted || existingUsers?.count !== 0) {
      throw new ORPCError("FORBIDDEN", { message: "Setup is already complete" });
    }

    await tx.insert(users).values({ id: userId, name: input.name, email, emailVerified: true, role: "superadmin" });
    await tx.insert(accounts).values({ userId, accountId: userId, providerId: "credential", password: passwordHash });
    await tx
      .update(instanceSettings)
      .set({ setupCompleted: true, appName: input.appName, defaultTimezone: input.defaultTimezone })
      .where(eq(instanceSettings.id, 1));
  });

  logger.info({ userId, email, ip: context.headers.get("x-real-ip") }, "superadmin created");
  await createSession(userId, context.headers, context.resHeaders);

  return { ok: true };
});
