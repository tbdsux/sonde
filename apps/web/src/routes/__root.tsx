import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { HeadContent, Link, Outlet, Scripts, createRootRouteWithContext, redirect } from "@tanstack/react-router";
import { THEME_SCRIPT } from "~/components/theme-toggle";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { orpc } from "~/orpc/client";
import appCss from "~/styles.css?url";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // First-run lock: until the superadmin exists, every page redirects to /setup.
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.query(orpc.auth.me.queryOptions({ staleTime: 30_000 }));

    if (!me.setupCompleted && location.pathname !== "/setup") {
      throw redirect({ to: "/setup" });
    }

    return { me };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Sonde" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // PNG for browsers without SVG favicons; `sizes` keeps the others on the SVG.
      { rel: "icon", href: "/favicon.png", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
    // In <head>, so the theme class is set before first paint.
    scripts: [{ children: THEME_SCRIPT }],
  }),
  component: RootComponent,
  notFoundComponent: NotFound,
});

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
}

function NotFound() {
  return (
    <main className="flex min-h-svh p-4">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Page not found</EmptyTitle>
          <EmptyDescription>
            Nothing lives at this address. <Link to="/">Go home</Link>.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // The theme script sets the html class before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
