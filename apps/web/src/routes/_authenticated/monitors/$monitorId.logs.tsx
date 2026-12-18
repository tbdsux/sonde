import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckLogs } from "~/components/features/analytics/check-logs";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";

// The Logs tab: every check of a resource over the picked range.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId/logs")({
  component: MonitorLogs,
});

function MonitorLogs() {
  const { monitor, range } = useMonitorDetail();

  // The tab is hidden for a monitor, but its address can still be opened.
  if (monitor.type === "group") {
    return (
      <p className="text-sm text-muted-foreground">
        A monitor has no checks of its own: each resource's logs are on its page, listed under{" "}
        <Link to="/monitors/$monitorId" params={{ monitorId: monitor.id }} className="underline">
          Overview
        </Link>
        .
      </p>
    );
  }

  // Keyed by monitor too: the route component stays mounted when moving between monitors.
  return <CheckLogs key={`${monitor.id}-${range}`} />;
}
