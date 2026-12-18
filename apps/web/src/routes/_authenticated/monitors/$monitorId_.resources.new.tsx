import { PulseRectangle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { canManage } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { EMPTY_MONITOR, MonitorForm } from "~/components/features/monitors/monitor-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { orpc } from "~/orpc/client";

// A URL, port or heartbeat to check, added under the monitor whose page links here.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId_/resources/new")({
  // Editors are for admins; the server refuses viewers' writes anyway.
  beforeLoad: ({ context, params }) => {
    if (!canManage(context.user.role)) {
      throw redirect({ to: "/monitors/$monitorId", params });
    }
  },
  component: NewResourcePage,
});

function NewResourcePage() {
  const { monitorId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.monitors.create.mutationOptions({
      onSuccess: async () => {
        // The monitor's status and uptime come from its resources, and the dashboard lists them too.
        await queryClient.invalidateQueries();
        await navigate({ to: "/monitors/$monitorId", params: { monitorId } });
      },
    }),
  );

  return (
    <main className="mx-auto max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={PulseRectangle01Icon} />
            New resource
          </CardTitle>
          <CardDescription>
            Start with what to check. It alerts its monitor's channels. Retries, status codes, keyword and other options are in Edit on the resource's page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MonitorForm defaultValues={{ ...EMPTY_MONITOR, parentId: monitorId }} isEdit={false} error={create.error} onSubmit={create.mutateAsync} />
        </CardContent>
      </Card>
    </main>
  );
}
