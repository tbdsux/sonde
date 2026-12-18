import { createFileRoute } from "@tanstack/react-router";
import { MonitorBadges } from "~/components/features/monitors/monitor-badges";
import { MonitorStatusPages } from "~/components/features/status-pages/monitor-status-pages";

// The Sharing tab: the public status pages that show this monitor, and its embeddable badges.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId/sharing")({
  component: MonitorSharing,
});

function MonitorSharing() {
  return (
    <>
      <MonitorStatusPages />
      <MonitorBadges />
    </>
  );
}
