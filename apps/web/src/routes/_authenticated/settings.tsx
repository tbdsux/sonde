import { createFileRoute } from "@tanstack/react-router";
import { PasskeysCard } from "~/components/features/settings/passkeys-card";
import { PasswordCard } from "~/components/features/settings/password-card";
import { ProfileCard } from "~/components/features/settings/profile-card";
import { SessionsCard } from "~/components/features/settings/sessions-card";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Your profile and how you sign in to this Sonde instance.</p>
      </div>
      <ProfileCard />
      <PasswordCard />
      <PasskeysCard />
      <SessionsCard />
    </main>
  );
}
