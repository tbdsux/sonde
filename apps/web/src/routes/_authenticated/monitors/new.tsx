import { PulseRectangle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { canManage } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { EMPTY_MONITOR, MonitorForm } from "~/components/features/monitors/monitor-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/monitors/new")({
  // Editors are for admins; the server refuses viewers' writes anyway.
  beforeLoad: ({ context }) => {
    if (!canManage(context.user.role)) {
      throw redirect({ to: "/monitors" });
    }
  },
  component: NewMonitorPage,
});

function NewMonitorPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.monitors.create.mutationOptions({
      onSuccess: async ({ id }) => {
        // The dashboard and status page editors list monitors too.
        await queryClient.invalidateQueries();
        await navigate({ to: "/monitors/$monitorId", params: { monitorId: id } });
      },
    }),
  );

  return (
    <main className="mx-auto max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={PulseRectangle01Icon} />
            New monitor
          </CardTitle>
          <CardDescription>
            Name the service or site and pick where its alerts go. Add the URLs, ports and heartbeats to check on its page next.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MonitorForm defaultValues={{ ...EMPTY_MONITOR, type: "group" }} isEdit={false} error={create.error} onSubmit={create.mutateAsync} />
        </CardContent>
      </Card>
    </main>
  );
}
