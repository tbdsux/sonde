import { LockPasswordIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { changePasswordInputSchema } from "@sonde/shared";
import { useMutation } from "@tanstack/react-query";
import { useAppForm } from "~/components/form/use-app-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { FieldDescription, FieldError, FieldGroup } from "~/components/ui/field";
import { orpc } from "~/orpc/client";

export function PasswordCard() {
  const change = useMutation(orpc.account.changePassword.mutationOptions());
  const form = useAppForm({
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    validators: { onSubmit: changePasswordInputSchema },
    onSubmit: async ({ value, formApi }) => {
      // The error is rendered from change.error below.
      await change.mutateAsync(value).then(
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
          <HugeiconsIcon icon={LockPasswordIcon} />
          Password
        </CardTitle>
        <CardDescription>Changing it signs you out everywhere except here.</CardDescription>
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
            <form.AppField name="currentPassword">
              {(field) => <field.PasswordField label="Current password" autoComplete="current-password" />}
            </form.AppField>
            <form.AppField name="newPassword">
              {(field) => <field.PasswordField label="New password" autoComplete="new-password" placeholder="At least 8 characters" />}
            </form.AppField>
            <form.AppField name="confirmPassword">
              {(field) => <field.PasswordField label="Confirm new password" autoComplete="new-password" />}
            </form.AppField>
            {change.error ? <FieldError>{change.error.message}</FieldError> : null}
            {change.isSuccess ? (
              <FieldDescription role="status">Password changed. Your other sessions were signed out.</FieldDescription>
            ) : null}
            <form.AppForm>
              <form.SubmitButton>Change password</form.SubmitButton>
            </form.AppForm>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
