import { ComputerPhoneSyncIcon, Logout01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QueryError } from "~/components/features/analytics/query-error";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Skeleton } from "~/components/ui/skeleton";
import { describeUserAgent } from "~/lib/user-agent";
import { client, orpc } from "~/orpc/client";

type Session = Awaited<ReturnType<typeof client.account.listSessions>>[number];

export function SessionsCard() {
  const queryClient = useQueryClient();
  const sessions = useQuery(orpc.account.listSessions.queryOptions());
  const revokeOthers = useMutation(
    orpc.account.revokeOtherSessions.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.account.listSessions.key() }),
    }),
  );
  const hasOthers = sessions.data?.some((session) => !session.current) ?? false;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={ComputerPhoneSyncIcon} />
          Sessions
        </CardTitle>
        <CardDescription>Where you're signed in. Sign out of any device you don't recognize.</CardDescription>
        {hasOthers ? (
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={revokeOthers.isPending}
              onClick={() => {
                if (window.confirm("Sign out of every other device?")) {
                  revokeOthers.mutate({});
                }
              }}
            >
              <HugeiconsIcon icon={Logout01Icon} data-icon="inline-start" />
              Sign out others
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2">
        {revokeOthers.error ? <p className="text-xs text-destructive">{revokeOthers.error.message}</p> : null}
        {sessions.isPending ? <Skeleton className="h-16 w-full" /> : null}
        {sessions.isError ? (
          <QueryError
            error={sessions.error}
            onRetry={() => {
              void sessions.refetch();
            }}
          />
        ) : null}
        {sessions.data?.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyTitle>No active sessions</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : null}
        {sessions.data && sessions.data.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {sessions.data.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SessionRow({ session }: { session: Session }) {
  const queryClient = useQueryClient();
  const revoke = useMutation(
    orpc.account.revokeSession.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.account.listSessions.key() }),
    }),
  );
  const device = describeUserAgent(session.userAgent);

  return (
    <li className="flex items-center justify-between gap-4 p-3">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium" title={session.userAgent ?? undefined}>
            {device}
          </span>
          {session.current ? <Badge variant="secondary">This device</Badge> : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {session.ipAddress ? `${session.ipAddress} · ` : ""}Signed in {session.createdAt.toLocaleDateString()} · Last active{" "}
          {session.lastActiveAt.toLocaleDateString()}
        </p>
        {revoke.error ? <p className="text-xs text-destructive">{revoke.error.message}</p> : null}
      </div>
      {session.current ? null : (
        <Button
          variant="outline"
          size="sm"
          disabled={revoke.isPending}
          onClick={() => {
            revoke.mutate({ id: session.id });
          }}
        >
          <HugeiconsIcon icon={Logout01Icon} data-icon="inline-start" />
          Sign out
        </Button>
      )}
    </li>
  );
}
