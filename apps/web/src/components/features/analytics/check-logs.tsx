import { ArrowLeft01Icon, ArrowRight01Icon, ListViewIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { formatMs } from "~/lib/analytics-format";
import { orpc } from "~/orpc/client";
import { QueryError } from "./query-error";

const PAGE_SIZE = 25;

// Raw checks in the selected range, newest first. The parent keys this by range, so paging restarts on change.
export function CheckLogs() {
  const { monitor, range } = useMonitorDetail();
  const [page, setPage] = useState(1);
  const logs = useQuery(
    orpc.analytics.checkLogs.queryOptions({
      input: { monitorId: monitor.id, range, page, pageSize: PAGE_SIZE },
      placeholderData: keepPreviousData,
      refetchInterval: page === 1 ? 30_000 : false,
    }),
  );
  const pageCount = Math.max(1, Math.ceil((logs.data?.total ?? 0) / PAGE_SIZE));

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={ListViewIcon} />
          Check log
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {logs.isPending ? <Skeleton className="h-64 w-full" /> : null}
        {logs.isError ? (
          <QueryError
            error={logs.error}
            onRetry={() => {
              void logs.refetch();
            }}
          />
        ) : null}
        {logs.data?.total === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No checks in this range yet.</p>
        ) : null}
        {logs.data && logs.data.total > 0 ? (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead className="text-right">Response</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.data.rows.map((row, index) => (
                  <TableRow key={`${String(row.checkedAt.getTime())}-${String(index)}`}>
                    <TableCell className="tabular-nums">{row.checkedAt.toLocaleString()}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell className="tabular-nums">{row.statusCode === 0 ? "—" : row.statusCode}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {monitor.type === "heartbeat" ? "—" : formatMs(row.responseTimeMs)}
                    </TableCell>
                    <TableCell className="max-w-md truncate" title={row.errorMessage}>
                      {row.errorCode === "" ? null : <span className="font-mono text-xs">{row.errorCode}</span>}{" "}
                      <span className="text-muted-foreground">{row.errorMessage}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                Page {page} of {pageCount} · {logs.data.total} checks
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage(page - 1);
                  }}
                >
                  <HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" />
                  Newer
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= Math.min(pageCount, 1000) || logs.isPlaceholderData}
                  onClick={() => {
                    setPage(page + 1);
                  }}
                >
                  Older
                  <HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" />
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
