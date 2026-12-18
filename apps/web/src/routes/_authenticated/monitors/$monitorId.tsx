import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import { QueryError } from "~/components/features/analytics/query-error";
import { RangePicker } from "~/components/features/analytics/range-picker";
import { EditMonitorSheet } from "~/components/features/monitors/edit-monitor-sheet";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { Badge } from "~/components/ui/badge";
import { buttonVariants } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { MonitorDetailProvider, useMonitorDetail } from "~/contexts/monitor-detail-context";
import { memberCountLabel } from "~/lib/monitor-groups";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

// A monitor's page: its header and tabs, with each tab a child route. The provider stays mounted across tabs, so
// the picked range carries over.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId")({
  component: MonitorPage,
});

function MonitorPage() {
  const { monitorId } = Route.useParams();
  const overview = useQuery(orpc.analytics.overview.queryOptions({ input: { monitorId }, refetchInterval: 30_000 }));
  // A monitor comes back with its resources.
  const monitor = overview.data?.find((row) => row.id === monitorId);
  const members = overview.data?.filter((row) => row.parentId === monitorId) ?? [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      {overview.isPending ? <Skeleton className="h-96 w-full" /> : null}
      {overview.isError ? (
        <QueryError
          error={overview.error}
          onRetry={() => {
            void overview.refetch();
          }}
        />
      ) : null}
      {overview.data && !monitor ? (
        <p className="text-muted-foreground">
          Monitor not found.{" "}
          <Link to="/monitors" className="underline">
            Back to monitors
          </Link>
        </p>
      ) : null}
      {monitor ? (
        <MonitorDetailProvider monitor={monitor} members={members}>
          <MonitorHeader />
          <MonitorTabs />
          <Outlet />
        </MonitorDetailProvider>
      ) : null}
    </main>
  );
}

function MonitorHeader() {
  const { monitor, members, range, setRange } = useMonitorDetail();
  const isGroup = monitor.type === "group";
  const canManage = useCanManage();

  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        {monitor.parentId ? <ParentLink monitorId={monitor.parentId} /> : null}
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">{monitor.name}</h1>
          <StatusBadge status={monitor.status} />
          {isGroup ? null : <Badge variant="outline">{monitor.type}</Badge>}
        </div>
        <p className="truncate font-mono text-xs text-muted-foreground">
          {isGroup ? memberCountLabel(members.length) : (monitor.heartbeatUrl ?? monitor.targetUrl)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <RangePicker value={range} onChange={setRange} />
        {canManage ? <EditMonitorSheet monitorId={monitor.id} name={monitor.name} isGroup={isGroup} /> : null}
      </div>
    </div>
  );
}

const TABS = [
  { to: "/monitors/$monitorId", label: "Overview" },
  { to: "/monitors/$monitorId/logs", label: "Logs" },
  { to: "/monitors/$monitorId/incidents", label: "Incidents" },
  { to: "/monitors/$monitorId/sharing", label: "Sharing" },
] as const;

function MonitorTabs() {
  const { monitor } = useMonitorDetail();
  // A monitor has no checks of its own: its resources' logs are on their pages.
  const tabs = monitor.type === "group" ? TABS.filter((tab) => tab.label !== "Logs") : TABS;

  return (
    <nav aria-label="Monitor sections" className="-mx-1 flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          params={{ monitorId: monitor.id }}
          // Overview is the parent path of every other tab: only an exact match makes it the current one.
          activeOptions={{ exact: true }}
          className="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground [&.active]:border-primary [&.active]:text-foreground"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

// A resource's way back to its monitor. The name is only the label, so the link works before (or without) it.
function ParentLink({ monitorId }: { monitorId: string }) {
  const parent = useQuery(orpc.monitors.get.queryOptions({ input: { id: monitorId } }));

  return (
    <Link to="/monitors/$monitorId" params={{ monitorId }} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ms-2.5" })}>
      <HugeiconsIcon icon={ArrowLeft02Icon} data-icon="inline-start" />
      {parent.data?.name ?? "Monitor"}
    </Link>
  );
}
