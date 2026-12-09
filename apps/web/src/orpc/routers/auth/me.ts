import { db } from "@sonde/db";
import { getSession } from "~/lib/auth";
import { publicProcedure } from "../../procedures";

// Public on purpose: route guards use it to send visitors to /setup or /login.
export const me = publicProcedure.handler(async ({ context }) => {
  const [settings, session] = await Promise.all([
    db.query.instanceSettings.findFirst({ columns: { setupCompleted: true } }),
    // Refreshes (or clears) the session cookie, like authedProcedure.
    getSession(context.headers, context.resHeaders),
  ]);

  return { setupCompleted: settings?.setupCompleted ?? false, user: session?.user ?? null };
});
