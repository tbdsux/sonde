import { accountRouter } from "./account/_route";
import { alertsRouter } from "./alerts/_route";
import { analyticsRouter } from "./analytics/_route";
import { authRouter } from "./auth/_route";
import { incidentsRouter } from "./incidents/_route";
import { monitorsRouter } from "./monitors/_route";
import { passkeysRouter } from "./passkeys/_route";
import { statusPagesRouter } from "./status-pages/_route";

export const appRouter = {
  auth: authRouter,
  monitors: monitorsRouter,
  analytics: analyticsRouter,
  incidents: incidentsRouter,
  alerts: alertsRouter,
  statusPages: statusPagesRouter,
  passkeys: passkeysRouter,
  account: accountRouter,
};

export type AppRouter = typeof appRouter;
