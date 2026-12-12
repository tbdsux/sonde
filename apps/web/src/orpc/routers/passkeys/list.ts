import { db, passkeys } from "@sonde/db";
import { asc, eq } from "drizzle-orm";
import { authedProcedure } from "../../procedures";

// The caller's own passkeys, without key material.
export const list = authedProcedure.handler(({ context }) =>
  db
    .select({
      id: passkeys.id,
      name: passkeys.name,
      deviceType: passkeys.deviceType,
      backedUp: passkeys.backedUp,
      createdAt: passkeys.createdAt,
    })
    .from(passkeys)
    .where(eq(passkeys.userId, context.session.user.id))
    .orderBy(asc(passkeys.createdAt)),
);
