import { Delete02Icon, FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { passkeyNameSchema } from "@sonde/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { QueryError } from "~/components/features/analytics/query-error";
import { useAppForm } from "~/components/form/use-app-form";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { FieldError, FieldGroup } from "~/components/ui/field";
import { Skeleton } from "~/components/ui/skeleton";
import { createPasskeyCredential, passkeyErrorMessage } from "~/lib/webauthn";
import { client, orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

type Passkey = Awaited<ReturnType<typeof client.passkeys.list>>[number];

const addPasskeySchema = z.object({ name: passkeyNameSchema });

function SettingsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">How you sign in to this Sonde instance.</p>
      </div>
      <PasskeysCard />
    </main>
  );
}

function PasskeysCard() {
  const queryClient = useQueryClient();
  const passkeys = useQuery(orpc.passkeys.list.queryOptions());
  const add = useMutation({
    mutationFn: async (name: string) => {
      const { challengeId, options } = await client.passkeys.registerOptions();
      const response = await createPasskeyCredential(options);

      return client.passkeys.register({ challengeId, name, response });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.passkeys.list.key() }),
  });
  const form = useAppForm({
    defaultValues: { name: "" },
    validators: { onSubmit: addPasskeySchema },
    onSubmit: async ({ value, formApi }) => {
      // The error is rendered from add.error below.
      await add.mutateAsync(value.name).then(
        () => {
          formApi.reset();
        },
        () => undefined,
      );
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={FingerPrintIcon} />
          Passkeys
        </CardTitle>
        <CardDescription>
          Sign in with your fingerprint, face or device PIN instead of your password. Your password keeps working.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {passkeys.isPending ? <Skeleton className="h-16 w-full" /> : null}
        {passkeys.isError ? (
          <QueryError
            error={passkeys.error}
            onRetry={() => {
              void passkeys.refetch();
            }}
          />
        ) : null}
        {passkeys.data?.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={FingerPrintIcon} />
              </EmptyMedia>
              <EmptyTitle>No passkeys yet</EmptyTitle>
              <EmptyDescription>Add one below to sign in without a password.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}
        {passkeys.data && passkeys.data.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {passkeys.data.map((passkey) => (
              <PasskeyRow key={passkey.id} passkey={passkey} />
            ))}
          </ul>
        ) : null}
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup>
            <form.AppField name="name">
              {(field) => (
                <field.TextField
                  label="New passkey name"
                  placeholder="e.g. MacBook, iPhone, YubiKey"
                  description="Your browser asks which device or password manager to save it in."
                />
              )}
            </form.AppField>
            {add.error ? <FieldError>{passkeyErrorMessage(add.error)}</FieldError> : null}
            <form.AppForm>
              <form.SubmitButton>Add passkey</form.SubmitButton>
            </form.AppForm>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function PasskeyRow({ passkey }: { passkey: Passkey }) {
  const queryClient = useQueryClient();
  const remove = useMutation(
    orpc.passkeys.delete.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.passkeys.list.key() }),
    }),
  );
  const name = passkey.name ?? "Unnamed passkey";

  return (
    <li className="flex items-center justify-between gap-4 p-3">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{name}</span>
          <Badge variant="outline">{passkey.deviceType === "multiDevice" ? "Synced" : "This device only"}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">Added {passkey.createdAt.toLocaleDateString()}</p>
        {remove.error ? <p className="text-xs text-destructive">{remove.error.message}</p> : null}
      </div>
      <Button
        variant="destructive"
        size="sm"
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(`Remove "${name}"? It can no longer sign in to this account.`)) {
            remove.mutate({ id: passkey.id });
          }
        }}
      >
        <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
        Remove
      </Button>
    </li>
  );
}
