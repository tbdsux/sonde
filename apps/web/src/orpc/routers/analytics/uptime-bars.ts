import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { getUptimeBarsWithGroups } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

// Health strips for up to 200 monitors or groups at once, keyed by id.
export const uptimeBars = authedProcedure
  .input(z.object({ monitorIds: z.array(z.uuid()).min(1).max(200), range: z.enum(ANALYTICS_RANGES) }))
  .handler(({ input }) => getUptimeBarsWithGroups(input.monitorIds, input.range));
