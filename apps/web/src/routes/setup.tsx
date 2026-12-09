import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { setupAdminInputSchema } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { BrandMark } from "~/components/brand-mark";
import { useAppForm } from "~/components/form/use-app-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { FieldError, FieldGroup } from "~/components/ui/field";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/setup")({
  // Once the superadmin exists, /setup is locked for good.
  beforeLoad: ({ context }) => {
    if (context.me.setupCompleted) {
      throw redirect({ to: context.me.user ? "/" : "/login" });
    }
  },
  component: SetupPage,
});

function SetupPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setupAdmin = useMutation(
    orpc.auth.setupAdmin.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.auth.me.key() });
        await navigate({ to: "/" });
      },
    }),
  );
  const form = useAppForm({
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      appName: "Sonde",
      defaultTimezone: "UTC",
    },
    validators: { onSubmit: setupAdminInputSchema },
    onSubmit: async ({ value }) => {
      // The error is rendered from setupAdmin.error below.
      await setupAdmin.mutateAsync(value).catch(() => undefined);
    },
  });

  return (
    <main className="bg-glow flex min-h-svh flex-col items-center justify-center gap-6 p-4">
      <div className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
        <BrandMark />
        Sonde
      </div>
      <Card className="w-full max-w-md shadow-xl shadow-primary/5">
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={UserAdd01Icon} />
            Set up Sonde
          </CardTitle>
          <CardDescription>Create the superadmin account. This page locks once it is done.</CardDescription>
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
              <form.AppField name="name">
                {(field) => <field.TextField label="Name" autoComplete="name" />}
              </form.AppField>
              <form.AppField name="email">
                {(field) => <field.TextField label="Email" type="email" autoComplete="email" />}
              </form.AppField>
              <form.AppField name="password">
                {(field) => <field.TextField label="Password" type="password" autoComplete="new-password" />}
              </form.AppField>
              <form.AppField name="confirmPassword">
                {(field) => <field.TextField label="Confirm password" type="password" autoComplete="new-password" />}
              </form.AppField>
              <form.AppField name="appName">
                {(field) => <field.TextField label="Instance name" />}
              </form.AppField>
              <form.AppField name="defaultTimezone">
                {(field) => <field.TextField label="Default time zone" placeholder="e.g. Europe/Berlin" />}
              </form.AppField>
              {setupAdmin.error ? <FieldError>{setupAdmin.error.message}</FieldError> : null}
              <form.AppForm>
                <form.SubmitButton>Create superadmin</form.SubmitButton>
              </form.AppForm>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
