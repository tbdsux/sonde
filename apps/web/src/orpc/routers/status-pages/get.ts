import { ORPCError } from "@orpc/server";
import { db, statusPageMonitors, statusPages } from "@sonde/db";
import type { StatusPageInput } from "@sonde/shared";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

export const get = authedProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [page] = await db.select().from(statusPages).where(eq(statusPages.id, input.id));

  if (!page) {
    throw new ORPCError("NOT_FOUND");
  }

  const monitors = await db
    .select({ monitorId: statusPageMonitors.monitorId, displayName: statusPageMonitors.displayName })
    .from(statusPageMonitors)
    .where(eq(statusPageMonitors.statusPageId, page.id))
    .orderBy(asc(statusPageMonitors.sortOrder));
  const values: StatusPageInput = { slug: page.slug, title: page.title, description: page.description, isPublished: page.isPublished, monitors };

  return { id: page.id, values };
});
