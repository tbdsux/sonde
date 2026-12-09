import { formatDuration } from "@sonde/shared";
import { Link } from "@tanstack/react-router";
import { Badge } from "~/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { openRowLink } from "~/lib/row-link";
import type { orpc } from "~/orpc/client";

type Incident = Awaited<ReturnType<typeof orpc.incidents.list.call>>[number];

const STATUS_CLASSES = {
  open: "bg-destructive/10 text-destructive",
  acknowledged: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  resolved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
};

export function IncidentStatusBadge({ status }: { status: keyof typeof STATUS_CLASSES }) {
  return <Badge className={STATUS_CLASSES[status]}>{status}</Badge>;
}

// Unresolved incidents are still running, so their duration counts up to now.
export function incidentDuration({ startedAt, durationSeconds }: Pick<Incident, "startedAt" | "durationSeconds">) {
  const seconds = durationSeconds ?? Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 1000));

  return durationSeconds === null ? `${formatDuration(seconds)} so far` : formatDuration(seconds);
}

export function IncidentTable({ incidents, showMonitor }: { incidents: Incident[]; showMonitor: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Started</TableHead>
          {showMonitor ? <TableHead>Monitor</TableHead> : null}
          <TableHead>Status</TableHead>
          <TableHead>Duration</TableHead>
          <TableHead>Cause</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {incidents.map((incident) => (
          <TableRow key={incident.id} className="cursor-pointer" onClick={openRowLink}>
            <TableCell className="tabular-nums">
              <Link to="/incidents/$incidentId" params={{ incidentId: incident.id }} className="font-medium hover:underline">
                {incident.startedAt.toLocaleString()}
              </Link>
            </TableCell>
            {showMonitor ? (
              <TableCell>
                <Link to="/monitors/$monitorId" params={{ monitorId: incident.monitorId }} className="hover:underline">
                  {incident.monitorName}
                </Link>
              </TableCell>
            ) : null}
            <TableCell>
              <IncidentStatusBadge status={incident.status} />
            </TableCell>
            <TableCell className="tabular-nums">{incidentDuration(incident)}</TableCell>
            <TableCell className="max-w-md truncate text-muted-foreground" title={incident.causeSummary ?? undefined}>
              {incident.causeSummary}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
