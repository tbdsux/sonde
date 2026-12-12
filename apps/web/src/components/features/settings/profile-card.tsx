import { UserCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { updateProfileInputSchema } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouteContext, useRouter } from "@tanstack/react-router";
import { useAppForm } from "~/components/form/use-app-form";
import { Badge } from "~/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { FieldDescription, FieldError, FieldGroup } from "~/components/ui/field";
import { orpc } from "~/orpc/client";

export function ProfileCard() {
  const user = useRouteContext({ from: "/_authenticated", select: (context) => context.user });
  const router = useRouter();
  const queryClient = useQueryClient();
  const update = useMutation(
    orpc.account.updateProfile.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.auth.me.key() });
        // Re-runs the route guards, so the header and route context show the new name and email.
        await router.invalidate();
      },
    }),
  );
  const form = useAppForm({
    defaultValues: { name: user.name, email: user.email },
    validators: { onSubmit: updateProfileInputSchema },
    onSubmit: async ({ value }) => {
      // The error is rendered from update.error below.
      await update.mutateAsync(value).catch(() => undefined);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={UserCircleIcon} />
          Profile
        </CardTitle>
        <CardDescription>Your name, and the email you sign in with.</CardDescription>
        <CardAction>
          <Badge variant="outline" title="Your role">
            {user.role}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <FieldGroup>
            <form.AppField name="name">{(field) => <field.TextField label="Name" autoComplete="name" />}</form.AppField>
            <form.AppField name="email">
              {(field) => <field.TextField label="Email" type="email" autoComplete="email" />}
            </form.AppField>
            {update.error ? <FieldError>{update.error.message}</FieldError> : null}
            {update.isSuccess ? <FieldDescription role="status">Profile saved.</FieldDescription> : null}
            <form.AppForm>
              <form.SubmitButton>Save profile</form.SubmitButton>
            </form.AppForm>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
