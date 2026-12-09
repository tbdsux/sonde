import { ORPCError } from "@orpc/client";
import type { AnalyticsRange } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { QueryError } from "~/components/features/analytics/query-error";
import { StatusPageBody } from "~/components/features/status-pages/status-page-body";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

// Public, outside /_authenticated: no sign-in needed. The procedure hides unpublished pages from visitors.
export const Route = createFileRoute("/status/$slug")({
  head: () => ({ meta: [{ title: "Status" }] }),
  component: PublicStatusPage,
});

// Not found, too many requests.
const NO_RETRY_STATUSES = new Set([404, 429]);

function PublicStatusPage() {
  const { slug } = Route.useParams();
  const [range, setRange] = useState<AnalyticsRange>("90d");
  const view = useQuery(
    orpc.statusPages.view.queryOptions({
      input: { slug, range },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
      // A missing page or a rate limit won't go away on a quick retry.
      retry: (failureCount, error) => failureCount < 3 && !(error instanceof ORPCError && NO_RETRY_STATUSES.has(error.status)),
    }),
  );

  return (
    <div className="bg-glow min-h-svh">
      <main className="mx-auto max-w-4xl space-y-6 p-6">
        {view.isPending ? <Skeleton className="h-96 w-full" /> : null}
        {view.isError ? (
          <QueryError
            error={view.error}
            onRetry={() => {
              void view.refetch();
            }}
          />
        ) : null}
        {view.data ? <StatusPageBody page={view.data} range={range} onRangeChange={setRange} /> : null}
      </main>
    </div>
  );
}
