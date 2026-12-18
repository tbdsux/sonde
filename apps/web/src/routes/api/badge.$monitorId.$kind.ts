import { ANALYTICS_RANGES } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { BADGE_KINDS, GREY, renderBadge, statusBadge, uptimeBadge } from "~/lib/badges";
import { getUptimeWithGroups, selectWithMembers, withGroupStatus } from "~/lib/monitors";
import { createRateLimiter } from "~/lib/rate-limit";

// Plenty for a README full of badges; image proxies like GitHub's camo also cache them for max-age.
const isAllowed = createRateLimiter({ limit: 120, windowMs: 60_000 });

const badgeSchema = z.object({
  monitorId: z.uuid(),
  kind: z.enum(BADGE_KINDS),
  range: z.enum(ANALYTICS_RANGES).default("30d"),
  label: z.string().trim().min(1).max(64).optional(),
});

// Errors are badges too, so an embed shows what went wrong instead of a broken image.
function svgResponse(svg: string, status = 200) {
  return new Response(svg, {
    status,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // A README shows a status change within a minute or two, without every view reaching the databases.
      "Cache-Control": "public, max-age=60",
      // An SVG opened on its own is a document: it may run nothing and load nothing.
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

// Public: anyone with the link sees the badge of a monitor that has badges turned on. Never its name or target.
async function handleBadge(request: Request, params: { monitorId: string; kind: string }) {
  // Path params last, so the query string can't override them.
  const parsed = badgeSchema.safeParse({ ...Object.fromEntries(new URL(request.url).searchParams), ...params });

  if (!parsed.success) {
    return svgResponse(renderBadge("badge", "invalid", GREY), 400);
  }

  // nginx sets X-Real-IP (docker/nginx/snippets/sonde-proxy.conf); without a proxy every visitor shares one bucket.
  if (!isAllowed(request.headers.get("x-real-ip") ?? "direct")) {
    return svgResponse(renderBadge("badge", "too many requests", GREY), 429);
  }

  const { monitorId, kind, range, label } = parsed.data;
  const rows = await selectWithMembers([monitorId]);
  const monitor = withGroupStatus(rows).find((row) => row.id === monitorId);

  // Badges off looks the same as no such monitor.
  if (!monitor?.badgeEnabled) {
    return svgResponse(renderBadge(label ?? "badge", "not found", GREY), 404);
  }

  if (kind === "status") {
    return svgResponse(statusBadge(monitor.status, label));
  }

  const uptimeLabel = label ?? `${range} uptime`;

  try {
    const uptime = await getUptimeWithGroups(rows);

    return svgResponse(uptimeBadge(uptime.get(monitorId)?.uptime[range] ?? null, uptimeLabel));
  } catch (err) {
    logger.error({ monitorId, err }, "badge uptime unavailable");

    return svgResponse(renderBadge(uptimeLabel, "unavailable", GREY), 503);
  }
}

export const Route = createFileRoute("/api/badge/$monitorId/$kind")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleBadge(request, params),
    },
  },
});
