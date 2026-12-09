import { checkLogs } from "./check-logs";
import { dashboard } from "./dashboard";
import { latency } from "./latency";
import { overview } from "./overview";
import { uptimeBars } from "./uptime-bars";

export const analyticsRouter = {
  overview,
  dashboard,
  latency,
  uptimeBars,
  checkLogs,
};
