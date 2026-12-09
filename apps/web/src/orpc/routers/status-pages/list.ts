import { db, statusPageMonitors, statusPages } from "@sonde/db";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

// Every page, seen from one monitor's page: displayName is its public name there, null when it isn't listed.
export const list = authedProcedure.input(z.object({ monitorId: z.uuid() })).handler(({ input }) =>
  db
    .select({
      id: statusPages.id,
      slug: statusPages.slug,
      title: statusPages.title,
      isPublished: statusPages.isPublished,
      displayName: statusPageMonitors.displayName,
    })
    .from(statusPages)
    .leftJoin(
      statusPageMonitors,
      and(eq(statusPageMonitors.statusPageId, statusPages.id), eq(statusPageMonitors.monitorId, input.monitorId)),
    )
    .orderBy(asc(statusPages.title)),
);
