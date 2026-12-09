import { getCheckLogs } from "@sonde/clickhouse";
import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

// Offset paging is capped at 1000 pages of up to 100 rows.
export const checkLogs = authedProcedure
  .input(
    z.object({
      monitorId: z.uuid(),
      range: z.enum(ANALYTICS_RANGES),
      page: z.int().min(1).max(1000).default(1),
      pageSize: z.int().min(10).max(100).default(25),
    }),
  )
  .handler(({ input }) => getCheckLogs(input.monitorId, input.range, input.page, input.pageSize));
