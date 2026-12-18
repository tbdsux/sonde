// Shields-style SVG badges served by /api/badge. Pure, so client-safe.
import type { AnalyticsRange } from "@sonde/shared";
import { formatMs, formatUptime } from "./analytics-format";

export const BADGE_KINDS = ["status", "uptime", "response", "cert"] as const;
export const BADGE_STATUSES = ["up", "down", "paused", "pending"] as const;
export const BADGE_STYLES = ["flat", "flat-square", "for-the-badge"] as const;

export type BadgeStatus = (typeof BADGE_STATUSES)[number];

export type BadgeKind = (typeof BADGE_KINDS)[number];
export type BadgeStyle = (typeof BADGE_STYLES)[number];

// The status badge's own text and color per status, e.g. { downMessage: "outage", downColor: "#fe7d37" }.
export type StatusOverrides = Partial<Record<`${BadgeStatus}Message` | `${BadgeStatus}Color`, string>>;

// Colors are "#rrggbb", as toBadgeColor returns them. `color` replaces the message's own color.
export interface BadgeOptions {
  style?: BadgeStyle;
  color?: string;
  labelColor?: string;
}

export const GREY = "#9f9f9f";
const DARK_GREY = "#555555";
const BRIGHT_GREEN = "#44cc11";
const GREEN = "#97ca00";
const YELLOW = "#dfb317";
const ORANGE = "#fe7d37";
const RED = "#e05d44";
const DAY_MS = 86_400_000;

const STATUS_COLORS: Record<BadgeStatus, string> = { up: BRIGHT_GREEN, down: RED, paused: GREY, pending: GREY };

// shields.io's color names, so its badge URLs carry over.
const NAMED_COLORS = new Map([
  ["brightgreen", BRIGHT_GREEN],
  ["green", GREEN],
  ["yellowgreen", "#a4a61d"],
  ["yellow", YELLOW],
  ["orange", ORANGE],
  ["red", RED],
  ["blue", "#007ec6"],
  ["grey", DARK_GREY],
  ["gray", DARK_GREY],
  ["lightgrey", GREY],
  ["lightgray", GREY],
]);

// for-the-badge: taller, capitals, letter-spaced, bold message, no text shadow.
const STYLES: Record<BadgeStyle, { height: number; radius: number; padding: number; fontSize: number; baseline: number; caps: boolean }> = {
  flat: { height: 20, radius: 3, padding: 5, fontSize: 11, baseline: 14, caps: false },
  "flat-square": { height: 20, radius: 0, padding: 5, fontSize: 11, baseline: 14, caps: false },
  "for-the-badge": { height: 28, radius: 0, padding: 9, fontSize: 10, baseline: 17.5, caps: true },
};

// Verdana 11px advance widths, roughly; anything else counts as 6.8. textLength fits the real glyphs to the total.
// shortcut: wide scripts (CJK, emoji) come out squeezed; use a real font table if non-Latin labels matter.
const CHAR_WIDTHS: [RegExp, number][] = [
  [/[ijlI.,:;|!'`]/, 3.2],
  [/[frt()[\]{} /\\"-]/, 4.4],
  [/[mwMW%@]/, 10.4],
  [/[A-Z]/, 7.6],
];

const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

export function textWidth(text: string) {
  let width = 0;

  for (const char of text) {
    width += CHAR_WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? 6.8;
  }

  return Math.ceil(width);
}

// for-the-badge text is 10px with 1.25px letter-spacing, and bold runs about 10% wider.
function measure(text: string, caps: boolean, bold: boolean) {
  return caps ? Math.ceil((textWidth(text) * 10 * (bold ? 1.1 : 1)) / 11 + 1.25 * Array.from(text).length) : textWidth(text);
}

export function escapeXml(text: string) {
  return text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

// A shields.io color name, or 3 or 6 hex digits with or without "#", as "#rrggbb". Null for anything else.
export function toBadgeColor(value: string) {
  const color = value.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(color)?.[1];

  if (hex === undefined) {
    return NAMED_COLORS.get(color) ?? null;
  }

  return `#${hex.length === 3 ? hex.replace(/./g, "$&$&") : hex}`;
}

// Dark text on light backgrounds, like shields.io; its 0.69 cut-off keeps white text on its yellow.
function textColors(background: string) {
  const rgb = Number.parseInt(background.slice(1), 16);
  const brightness = ((rgb >> 16) * 299 + ((rgb >> 8) & 255) * 587 + (rgb & 255) * 114) / 255_000;

  return brightness > 0.69 ? { fill: "#333", shadow: "#ccc" } : { fill: "#fff", shadow: "#010101" };
}

export function renderBadge(label: string, message: string, color: string, options: BadgeOptions = {}) {
  const { height, radius, padding, fontSize, baseline, caps } = STYLES[options.style ?? "flat"];
  const labelColor = options.labelColor ?? DARK_GREY;
  const messageColor = options.color ?? color;
  // The label comes from the query string. Control characters are invalid in XML: dropped, not escaped.
  const cleanLabel = label.replace(/\p{Cc}/gu, "");
  const cleanMessage = message.replace(/\p{Cc}/gu, "");
  // Capitalized before measuring: "ß" becomes "SS".
  const [labelShown, messageShown] = caps ? [cleanLabel.toUpperCase(), cleanMessage.toUpperCase()] : [cleanLabel, cleanMessage];
  const labelLength = measure(labelShown, caps, false);
  const messageLength = measure(messageShown, caps, caps);
  const labelWidth = labelLength + 2 * padding;
  const width = labelWidth + messageLength + 2 * padding;
  const title = `${escapeXml(cleanLabel)}: ${escapeXml(cleanMessage)}`;
  const size = `width="${String(width)}" height="${String(height)}"`;

  const text = (center: number, length: number, shown: string, background: string, bold: boolean) => {
    const { fill, shadow } = textColors(background);
    const attrs = `x="${String(center)}" textLength="${String(length)}"${bold ? ' font-weight="bold"' : ""}`;
    const escaped = escapeXml(shown);
    const shadowText = caps ? "" : `<text ${attrs} y="${String(baseline + 1)}" fill="${shadow}" fill-opacity=".3">${escaped}</text>`;

    return `${shadowText}<text ${attrs} y="${String(baseline)}" fill="${fill}">${escaped}</text>`;
  };

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" ${size} role="img" aria-label="${title}">`,
    `<title>${title}</title>`,
    `<clipPath id="r"><rect ${size} rx="${String(radius)}" fill="#fff"/></clipPath>`,
    `<g clip-path="url(#r)"><rect width="${String(labelWidth)}" height="${String(height)}" fill="${labelColor}"/>`,
    `<rect x="${String(labelWidth)}" width="${String(width - labelWidth)}" height="${String(height)}" fill="${messageColor}"/></g>`,
    `<g text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="${String(fontSize)}">`,
    text(labelWidth / 2, labelLength, labelShown, labelColor, false),
    text(labelWidth + (width - labelWidth) / 2, messageLength, messageShown, messageColor, caps),
    `</g></svg>`,
  ].join("");
}

export function defaultBadgeLabel(kind: BadgeKind, range: AnalyticsRange) {
  return { status: "status", uptime: `${range} uptime`, response: "response time", cert: "certificate" }[kind];
}

// A status's own color beats `color`, which beats the default.
export function statusBadge(status: BadgeStatus, label = "status", options: BadgeOptions = {}, overrides: StatusOverrides = {}) {
  const color = overrides[`${status}Color`];

  return renderBadge(label, overrides[`${status}Message`] ?? status, STATUS_COLORS[status], color ? { ...options, color } : options);
}

function uptimeColor(ratio: number) {
  if (ratio >= 0.999) {
    return BRIGHT_GREEN;
  }

  if (ratio >= 0.99) {
    return GREEN;
  }

  return ratio >= 0.95 ? YELLOW : RED;
}

// `ratio` is null without checks in the range.
export function uptimeBadge(ratio: number | null, label: string, options: BadgeOptions = {}) {
  return ratio === null
    ? renderBadge(label, "no data", GREY, options)
    : renderBadge(label, formatUptime(ratio), uptimeColor(ratio), options);
}

function responseColor(ms: number) {
  if (ms <= 200) {
    return BRIGHT_GREEN;
  }

  if (ms <= 500) {
    return GREEN;
  }

  return ms <= 1000 ? YELLOW : ORANGE;
}

// `ms` is the 24h average of successful checks; null without any.
export function responseBadge(ms: number | null, label: string, options: BadgeOptions = {}) {
  return ms === null ? renderBadge(label, "no data", GREY, options) : renderBadge(label, formatMs(ms), responseColor(ms), options);
}

// `expiresAt` is null until a check reads a certificate.
export function certBadge(expiresAt: Date | null, label: string, options: BadgeOptions = {}, now = Date.now()) {
  if (expiresAt === null) {
    return renderBadge(label, "no data", GREY, options);
  }

  const msLeft = expiresAt.getTime() - now;
  const days = Math.floor(msLeft / DAY_MS);

  if (msLeft <= 0) {
    return renderBadge(label, "expired", RED, options);
  }

  if (days === 0) {
    return renderBadge(label, "expires today", ORANGE, options);
  }

  const message = `${String(days)} day${days === 1 ? "" : "s"} left`;

  if (days > 14) {
    return renderBadge(label, message, BRIGHT_GREEN, options);
  }

  return renderBadge(label, message, days > 7 ? YELLOW : ORANGE, options);
}
