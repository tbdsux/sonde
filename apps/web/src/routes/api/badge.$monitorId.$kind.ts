import { ANALYTICS_RANGES } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  BADGE_KINDS,
  BADGE_STYLES,
  GREY,
  certBadge,
  defaultBadgeLabel,
  renderBadge,
  responseBadge,
  statusBadge,
  toBadgeColor,
  uptimeBadge,
} from "~/lib/badges";
import { getUptimeWithGroups, selectWithMembers, withGroupStatus } from "~/lib/monitors";
import { createRateLimiter } from "~/lib/rate-limit";

// Plenty for a README full of badges; image proxies like GitHub's camo also cache them for max-age.
const isAllowed = createRateLimiter({ limit: 120, windowMs: 60_000 });

// The color goes into an SVG attribute: only what toBadgeColor recognizes gets through.
const colorSchema = z.string().transform(toBadgeColor).pipe(z.string()).optional();
const textSchema = z.string().trim().min(1).max(64).optional();

const badgeSchema = z.object({
  monitorId: z.uuid(),
  kind: z.enum(BADGE_KINDS),
  range: z.enum(ANALYTICS_RANGES).default("30d"),
  label: textSchema,
  style: z.enum(BADGE_STYLES).default("flat"),
  color: colorSchema,
  labelColor: colorSchema,
  // Status badge only.
  upMessage: textSchema,
  downMessage: textSchema,
  pausedMessage: textSchema,
  pendingMessage: textSchema,
  upColor: colorSchema,
  downColor: colorSchema,
  pausedColor: colorSchema,
  pendingColor: colorSchema,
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

  const { monitorId, kind, range, label, style, color, labelColor, ...statusOverrides } = parsed.data;
  const options = { style, color, labelColor };
  // Errors keep the asked-for shape but stay grey, so they don't pass for a result.
  const errorOptions = { style, labelColor };

  // nginx sets X-Real-IP (docker/nginx/snippets/sonde-proxy.conf); without a proxy every visitor shares one bucket.
  if (!isAllowed(request.headers.get("x-real-ip") ?? "direct")) {
    return svgResponse(renderBadge("badge", "too many requests", GREY, errorOptions), 429);
  }

  const rows = await selectWithMembers([monitorId]);
  const monitor = withGroupStatus(rows).find((row) => row.id === monitorId);

  // Badges off looks the same as no such monitor.
  if (!monitor?.badgeEnabled) {
    return svgResponse(renderBadge(label ?? "badge", "not found", GREY, errorOptions), 404);
  }

  const badgeLabel = label ?? defaultBadgeLabel(kind, range);

  if (kind === "status") {
    return svgResponse(statusBadge(monitor.status, badgeLabel, options, statusOverrides));
  }

  if (kind === "cert") {
    return svgResponse(certBadge(monitor.sslExpiresAt, badgeLabel, options));
  }

  try {
    const stats = (await getUptimeWithGroups(rows)).get(monitorId);

    return svgResponse(
      kind === "uptime"
        ? uptimeBadge(stats?.uptime[range] ?? null, badgeLabel, options)
        : responseBadge(stats?.avgResponseMs24h ?? null, badgeLabel, options),
    );
  } catch (err) {
    logger.error({ monitorId, kind, err }, "badge data unavailable");

    return svgResponse(renderBadge(badgeLabel, "unavailable", GREY, errorOptions), 503);
  }
}

export const Route = createFileRoute("/api/badge/$monitorId/$kind")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleBadge(request, params),
    },
  },
});
