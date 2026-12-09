import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { getStatusPageComponents } from "~/lib/status-pages";
import { authedProcedure } from "../../procedures";

// The components of a page being edited, before it is saved. Each is named by its monitor id, so the editor can show
// its unsaved public names without a refetch on every keystroke.
export const preview = authedProcedure
  .input(z.object({ monitorIds: z.array(z.uuid()).max(50), range: z.enum(ANALYTICS_RANGES) }))
  .handler(({ input }) =>
    getStatusPageComponents(
      input.monitorIds.map((monitorId) => ({ monitorId, name: monitorId })),
      input.range,
    ),
  );
