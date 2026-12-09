import { Alert02Icon, CheckmarkCircle02Icon, Layers01Icon, PercentCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AnalyticsRange } from "@sonde/shared";
import { RANGE_SPECS } from "@sonde/shared";
import { cn } from "cn";
import type { ReactNode } from "react";
import { RangePicker } from "~/components/features/analytics/range-picker";
import { UptimeLegend, UptimeStrip } from "~/components/features/analytics/uptime-strip";
import { IncidentStatusBadge, incidentDuration } from "~/components/features/incidents/incident-table";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { ThemeToggle } from "~/components/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { formatUptime } from "~/lib/analytics-format";
import type { OverallTone } from "~/lib/status-summary";
import { overallStatus } from "~/lib/status-summary";
import type { orpc } from "~/orpc/client";

export type StatusPageView = Awaited<ReturnType<typeof orpc.statusPages.view.call>>;

const TONE_CLASSES: Record<OverallTone, string> = {
  up: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  partial: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  down: "border-destructive/30 bg-destructive/10 text-destructive",
  none: "border-border bg-muted text-muted-foreground",
};

// The editor's inline controls, shown in place of the page's own text. Visitors get none.
export type StatusPageEditSlots = {
  title: ReactNode;
  description: ReactNode;
  componentName: (index: number) => ReactNode;
  componentControls: (index: number) => ReactNode;
  addComponent: ReactNode;
};

// What a visitor sees on a status page; with `edit`, the same page made editable in place.
export function StatusPageBody({
  page,
  range,
  onRangeChange,
  edit,
}: {
  page: StatusPageView;
  range: AnalyticsRange;
  onRangeChange: (range: AnalyticsRange) => void;
  edit?: StatusPageEditSlots;
}) {
  const overall = overallStatus(page.monitors.map((monitor) => monitor.status));
  const ratios = page.monitors.flatMap((monitor) => monitor.uptime[range] ?? []);
  const averageUptime = ratios.length === 0 ? null : ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  const activeIncidents = page.incidents.filter((incident) => incident.resolvedAt === null).length;
  const cards = [
    ["Components up", `${String(page.monitors.filter((monitor) => monitor.status === "up").length)}/${String(page.monitors.length)}`, CheckmarkCircle02Icon],
    ["Active incidents", String(activeIncidents), Alert02Icon],
    [`Uptime (${range})`, formatUptime(averageUptime), PercentCircleIcon],
  ] as const;

  return (
    <>
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-4">
          {edit ? edit.title : <h1 className="text-3xl font-semibold">{page.title}</h1>}
          <ThemeToggle />
        </div>
        {edit?.description ?? (page.description ? <p className="text-muted-foreground">{page.description}</p> : null)}
        {page.isPublished ? null : (
          <p className="text-sm text-amber-700 dark:text-amber-400">Unpublished: only signed-in users can see this page.</p>
        )}
      </header>
      <div role="status" className={cn("rounded-xl border px-5 py-4 text-lg font-medium", TONE_CLASSES[overall.tone])}>
        {overall.label}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {cards.map(([label, value, icon]) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>
                <HugeiconsIcon icon={icon} />
                {label}
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>
              <HugeiconsIcon icon={Layers01Icon} />
              Components
            </CardTitle>
            <CardDescription>
              <UptimeLegend />
            </CardDescription>
          </div>
          <RangePicker value={range} onChange={onRangeChange} />
        </CardHeader>
        <CardContent className="space-y-6">
          {page.monitors.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is listed on this page yet.</p> : null}
          {page.monitors.map((monitor, index) => (
            // Public names are not unique and ids are not exposed; the list order is stable.
            <div key={index} className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-2">
                  {edit ? edit.componentName(index) : <span className="truncate font-medium">{monitor.name}</span>}
                  <StatusBadge status={monitor.status} />
                </div>
                <div className="flex items-center gap-2">
                  {edit?.componentControls(index)}
                  <span className="text-sm tabular-nums text-muted-foreground">{formatUptime(monitor.uptime[range])}</span>
                </div>
              </div>
              <UptimeStrip bars={monitor.bars} stepSeconds={RANGE_SPECS[range].barSeconds} />
            </div>
          ))}
          {edit?.addComponent}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={Alert02Icon} />
            Incidents
          </CardTitle>
          <CardDescription>Last 90 days</CardDescription>
        </CardHeader>
        <CardContent>
          {page.incidents.length === 0 ? <p className="text-sm text-muted-foreground">No incidents reported.</p> : null}
          <ul className="divide-y">
            {page.incidents.map((incident) => (
              <li key={`${incident.monitorName}-${String(incident.startedAt.getTime())}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                <IncidentStatusBadge status={incident.resolvedAt ? "resolved" : "open"} />
                <span className="font-medium">{incident.monitorName}</span>
                <span className="tabular-nums text-muted-foreground">{incident.startedAt.toLocaleString()}</span>
                <span className="ml-auto tabular-nums text-muted-foreground">{incidentDuration(incident)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
