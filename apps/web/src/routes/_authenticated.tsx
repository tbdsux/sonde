import { Alert02Icon, Logout01Icon, Notification03Icon, PulseRectangle01Icon, Settings02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { BrandMark } from "~/components/brand-mark";
import { ThemeToggle } from "~/components/theme-toggle";
import { Button, buttonVariants } from "~/components/ui/button";
import { orpc } from "~/orpc/client";

const NAV_LINKS = [
  ["/monitors", "Monitors", PulseRectangle01Icon],
  ["/incidents", "Incidents", Alert02Icon],
  ["/alerts", "Alerts", Notification03Icon],
] as const;

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context }) => {
    if (!context.me.user) {
      throw redirect({ to: "/login" });
    }

    return { user: context.me.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useMutation(
    orpc.auth.logout.mutationOptions({
      // Only on success: after a failed logout the session is still valid, and /login would bounce straight back.
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.auth.me.key() });
        await navigate({ to: "/login" });
        // Nothing of this user's (monitor headers included) stays in memory for whoever signs in next.
        queryClient.clear();
      },
    }),
  );

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b bg-background/75 px-4 backdrop-blur-lg sm:px-8">
        <nav className="flex items-center gap-6 text-sm lg:gap-10">
          <Link to="/" className="flex items-center gap-2.5 text-base font-semibold tracking-tight">
            <BrandMark />
            Sonde
          </Link>
          <div className="flex items-center gap-1 lg:gap-2">
            {NAV_LINKS.map(([to, label, icon]) => (
              <Link
                key={to}
                to={to}
                className="inline-flex items-center gap-2 rounded-full px-3 py-2 font-medium whitespace-nowrap text-muted-foreground transition-colors lg:px-4 hover:bg-accent hover:text-accent-foreground [&.active]:bg-primary/10 [&.active]:text-primary"
              >
                <HugeiconsIcon icon={icon} className="size-4" />
                {label}
              </Link>
            ))}
          </div>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          <span className="hidden text-muted-foreground lg:inline">{user.email}</span>
          <Link to="/settings" aria-label="Settings" title="Settings" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <HugeiconsIcon icon={Settings02Icon} />
          </Link>
          <ThemeToggle />
          <Button
            variant="outline"
            size="sm"
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate({});
            }}
          >
            <HugeiconsIcon icon={Logout01Icon} data-icon="inline-start" />
            Log out
          </Button>
          {logout.isError && (
            <span role="alert" className="text-destructive">
              Couldn't log out, try again
            </span>
          )}
        </div>
      </header>
      <Outlet />
    </div>
  );
}
