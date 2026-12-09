import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EditSheet } from "~/components/edit-sheet";
import { ChannelForm } from "~/components/features/alerts/channel-form";
import { QueryError } from "~/components/features/analytics/query-error";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

export function EditChannelSheet({ channelId, name }: { channelId: string; name: string }) {
  return (
    <EditSheet title="Edit notification channel" description={name}>
      {(close) => <EditChannelForm channelId={channelId} onSaved={close} />}
    </EditSheet>
  );
}

function EditChannelForm({ channelId, onSaved }: { channelId: string; onSaved: () => void }) {
  const queryClient = useQueryClient();
  // Holds decrypted secrets: dropped from the cache as soon as the sheet closes.
  const channel = useQuery(orpc.alerts.getChannel.queryOptions({ input: { id: channelId }, gcTime: 0 }));
  const update = useMutation(
    orpc.alerts.updateChannel.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.alerts.key() });
        onSaved();
      },
    }),
  );

  if (channel.isPending) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (channel.isError) {
    return (
      <QueryError
        error={channel.error}
        onRetry={() => {
          void channel.refetch();
        }}
      />
    );
  }

  return (
    <ChannelForm
      defaultValues={channel.data.values}
      submitLabel="Save changes"
      error={update.error}
      onSubmit={(values) => update.mutateAsync({ id: channelId, values })}
    />
  );
}
