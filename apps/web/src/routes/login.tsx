import { FingerPrintIcon, Login01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { loginInputSchema } from "@sonde/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { BrandMark } from "~/components/brand-mark";
import { useAppForm } from "~/components/form/use-app-form";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { FieldError, FieldGroup, FieldSeparator } from "~/components/ui/field";
import { getPasskeyCredential, passkeyErrorMessage } from "~/lib/webauthn";
import { client, orpc } from "~/orpc/client";

export const Route = createFileRoute("/login")({
  beforeLoad: ({ context }) => {
    if (context.me.user) {
      throw redirect({ to: "/" });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const onSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: orpc.auth.me.key() });
    await navigate({ to: "/" });
  };
  const login = useMutation(orpc.auth.login.mutationOptions({ onSuccess }));
  const passkeyLogin = useMutation({
    mutationFn: async () => {
      const { challengeId, options } = await client.auth.passkeyLoginOptions();

      return client.auth.passkeyLogin({ challengeId, response: await getPasskeyCredential(options) });
    },
    onSuccess,
  });
  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    validators: { onSubmit: loginInputSchema },
    onSubmit: async ({ value }) => {
      // The error is rendered from login.error below.
      await login.mutateAsync(value).catch(() => undefined);
    },
  });

  return (
    <main className="bg-glow flex min-h-svh flex-col items-center justify-center gap-6 p-4">
      <div className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
        <BrandMark />
        Sonde
      </div>
      <Card className="w-full max-w-sm shadow-xl shadow-primary/5">
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={Login01Icon} />
            Sign in
          </CardTitle>
          <CardDescription>Sign in to your Sonde instance.</CardDescription>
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
              <form.AppField name="email">
                {(field) => <field.TextField label="Email" type="email" autoComplete="email" placeholder="you@example.com" />}
              </form.AppField>
              <form.AppField name="password">
                {(field) => <field.PasswordField label="Password" autoComplete="current-password" placeholder="Enter your password" />}
              </form.AppField>
              {login.error ? <FieldError>{login.error.message}</FieldError> : null}
              <form.AppForm>
                <form.SubmitButton>Sign in</form.SubmitButton>
              </form.AppForm>
              <FieldSeparator>or</FieldSeparator>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={passkeyLogin.isPending}
                onClick={() => {
                  passkeyLogin.mutate();
                }}
              >
                <HugeiconsIcon icon={FingerPrintIcon} data-icon="inline-start" />
                Sign in with a passkey
              </Button>
              {passkeyLogin.error ? <FieldError>{passkeyErrorMessage(passkeyLogin.error)}</FieldError> : null}
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
