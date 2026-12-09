import { Notification03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { EMPTY_CHANNEL, canManage } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ChannelForm } from "~/components/features/alerts/channel-form";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/alerts/new")({
  // Editors are for admins; the server refuses viewers' writes anyway.
  beforeLoad: ({ context }) => {
    if (!canManage(context.user.role)) {
      throw redirect({ to: "/alerts" });
    }
  },
  component: NewChannelPage,
});

function NewChannelPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.alerts.createChannel.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.alerts.key() });
        await navigate({ to: "/alerts" });
      },
    }),
  );

  return (
    <main className="mx-auto max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={Notification03Icon} />
            New notification channel
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ChannelForm defaultValues={EMPTY_CHANNEL} submitLabel="Create channel" error={create.error} onSubmit={create.mutateAsync} />
        </CardContent>
      </Card>
    </main>
  );
}
