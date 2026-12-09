import { getLatency } from "@sonde/clickhouse";
import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

export const latency = authedProcedure
  .input(z.object({ monitorId: z.uuid(), range: z.enum(ANALYTICS_RANGES) }))
  .handler(({ input }) => getLatency(input.monitorId, input.range));
