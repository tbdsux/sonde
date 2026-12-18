import { EMPTY_STATUS_PAGE, canManage } from "@sonde/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { StatusPageEditor } from "~/components/features/status-pages/status-page-editor";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

// A new status page, started from a monitor's page with that monitor on it.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId_/status-pages/new")({
  // Editors are for admins; the server refuses viewers' writes anyway.
  beforeLoad: ({ context, params }) => {
    if (!canManage(context.user.role)) {
      throw redirect({ to: "/monitors/$monitorId/sharing", params });
    }
  },
  component: NewStatusPagePage,
});

function NewStatusPagePage() {
  const { monitorId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const monitors = useQuery(orpc.monitors.list.queryOptions());
  const create = useMutation(
    orpc.statusPages.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.statusPages.key() });
        await navigate({ to: "/monitors/$monitorId/sharing", params: { monitorId } });
      },
    }),
  );

  if (monitors.isPending) {
    return <Skeleton className="m-6 h-96" />;
  }

  // Without the monitor list (the editor shows its error) the page starts empty.
  const monitor = monitors.data?.find((row) => row.id === monitorId);

  return (
    <StatusPageEditor
      defaultValues={{ ...EMPTY_STATUS_PAGE, monitors: monitor ? [{ monitorId, displayName: monitor.name }] : [] }}
      isEdit={false}
      error={create.error}
      onSubmit={create.mutateAsync}
      monitorId={monitorId}
    />
  );
}
