import { Add01Icon, Delete02Icon, Globe02Icon, LinkSquare02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { QueryError } from "~/components/features/analytics/query-error";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { openRowLink } from "~/lib/row-link";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

type StatusPage = Awaited<ReturnType<typeof orpc.statusPages.list.call>>[number];

// Status pages, managed from a monitor's page: where it shows and under what name. Adding it to a page, creating one or
// editing one opens the page itself in the editor.
export function MonitorStatusPages() {
  const { monitor } = useMonitorDetail();
  const statusPages = useQuery(orpc.statusPages.list.queryOptions({ input: { monitorId: monitor.id } }));
  const canManage = useCanManage();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={Globe02Icon} />
          Status pages
        </CardTitle>
        <CardDescription>
          Public pages that show this {monitor.type === "group" ? "group" : "monitor"}. Rename, reorder or remove it in a
          page's editor.
        </CardDescription>
        {canManage ? (
          <CardAction>
            <Button size="sm" asChild>
              <Link to="/monitors/$monitorId/status-pages/new" params={{ monitorId: monitor.id }}>
                <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
                New status page
              </Link>
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {statusPages.isPending ? <Skeleton className="h-24 w-full" /> : null}
        {statusPages.isError ? (
          <QueryError
            error={statusPages.error}
            onRetry={() => {
              void statusPages.refetch();
            }}
          />
        ) : null}
        {statusPages.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">No status pages yet. Create one to show this monitor publicly.</p>
        ) : null}
        {statusPages.data && statusPages.data.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Page</TableHead>
                <TableHead>Shown as</TableHead>
                <TableHead>Visibility</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statusPages.data.map((statusPage) => (
                <TableRow key={statusPage.id} className="cursor-pointer" onClick={openRowLink}>
                  <TableCell>
                    <div className="font-medium">{statusPage.title}</div>
                    <div className="font-mono text-xs text-muted-foreground">/status/{statusPage.slug}</div>
                  </TableCell>
                  <TableCell>
                    {statusPage.displayName ?? <span className="text-muted-foreground">Not on this page</span>}
                  </TableCell>
                  <TableCell>
                    {statusPage.isPublished ? <Badge>Published</Badge> : <Badge variant="outline">Unpublished</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <StatusPageActions statusPage={statusPage} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
    </Card>
  );
}

function StatusPageActions({ statusPage }: { statusPage: StatusPage }) {
  const { monitor } = useMonitorDetail();
  const queryClient = useQueryClient();
  const remove = useMutation(
    orpc.statusPages.delete.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.statusPages.key() }),
    }),
  );
  const isListed = statusPage.displayName !== null;
  const canManage = useCanManage();

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" asChild>
          <a href={`/status/${statusPage.slug}`} target="_blank" rel="noreferrer">
            <HugeiconsIcon icon={LinkSquare02Icon} data-icon="inline-start" />
            View
          </a>
        </Button>
        {canManage ? (
          <>
            {/* data-row-target: a click anywhere on the row opens the editor (see openRowLink). */}
            <Button variant="outline" size="sm" asChild>
              <Link
                to="/monitors/$monitorId/status-pages/$statusPageId"
                params={{ monitorId: monitor.id, statusPageId: statusPage.id }}
                search={isListed ? {} : { add: true }}
                data-row-target
              >
                <HugeiconsIcon icon={isListed ? PencilEdit02Icon : Add01Icon} data-icon="inline-start" />
                {isListed ? "Edit" : "Add to page"}
              </Link>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Delete the "${statusPage.title}" status page? Its monitors stay.`)) {
                  remove.mutate({ id: statusPage.id });
                }
              }}
            >
              <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
              Delete
            </Button>
          </>
        ) : null}
      </div>
      {remove.error ? <span className="text-xs text-destructive">{remove.error.message}</span> : null}
    </div>
  );
}
