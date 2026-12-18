import { canManage } from "@sonde/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { QueryError } from "~/components/features/analytics/query-error";
import { StatusPageEditor } from "~/components/features/status-pages/status-page-editor";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

// Edits a status page from a monitor's page. `add` starts the editor with that monitor appended, so the page shows it
// before anything is saved.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId_/status-pages/$statusPageId")({
  // Editors are for admins; the server refuses viewers' writes anyway.
  beforeLoad: ({ context, params }) => {
    if (!canManage(context.user.role)) {
      throw redirect({ to: "/monitors/$monitorId/sharing", params: { monitorId: params.monitorId } });
    }
  },
  validateSearch: z.object({ add: z.boolean().optional() }),
  component: EditStatusPagePage,
});

function EditStatusPagePage() {
  const { monitorId, statusPageId } = Route.useParams();
  const { add } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const statusPage = useQuery(orpc.statusPages.get.queryOptions({ input: { id: statusPageId } }));
  const monitors = useQuery(orpc.monitors.list.queryOptions());
  const update = useMutation(
    orpc.statusPages.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.statusPages.key() });
        await navigate({ to: "/monitors/$monitorId/sharing", params: { monitorId } });
      },
    }),
  );

  if (statusPage.isPending || monitors.isPending) {
    return <Skeleton className="m-6 h-96" />;
  }

  if (statusPage.isError) {
    return (
      <main className="p-6">
        <QueryError
          error={statusPage.error}
          onRetry={() => {
            void statusPage.refetch();
          }}
        />
      </main>
    );
  }

  const { values } = statusPage.data;
  // Without the monitor list (the editor shows its error) the page opens as saved.
  const monitor = monitors.data?.find((row) => row.id === monitorId);
  const isListed = values.monitors.some((row) => row.monitorId === monitorId);

  return (
    <StatusPageEditor
      defaultValues={
        add && monitor && !isListed ? { ...values, monitors: [...values.monitors, { monitorId, displayName: monitor.name }] } : values
      }
      savedValues={values}
      isEdit
      error={update.error}
      onSubmit={(newValues) => update.mutateAsync({ id: statusPageId, values: newValues })}
      monitorId={monitorId}
    />
  );
}
