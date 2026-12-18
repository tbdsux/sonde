import assert from "node:assert/strict";
import { test } from "node:test";
import { renderBadge, statusBadge, textWidth, toBadgeColor, uptimeBadge } from "./badges";

void test("label text from the query string can't break out of the SVG", () => {
  const svg = renderBadge(`<script>alert("x")</script>&'`, "up", "#44cc11");

  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;&amp;&apos;/);
  // Control characters are invalid XML: they would turn the badge into a broken image.
  assert.match(renderBadge("a\u0000b\u001fc", "up", "#44cc11"), /<title>abc: up<\/title>/);
});

void test("the badge is as wide as its two texts plus padding, measured before escaping", () => {
  const width = Number(/<svg[^>]* width="(\d+)"/.exec(renderBadge("a&b", "up", "#44cc11"))?.[1]);

  assert.equal(width, textWidth("a&b") + 10 + textWidth("up") + 10);
  assert.ok(textWidth("mmm") > textWidth("iii"));
});

void test("status badges show the state with its color", () => {
  assert.match(statusBadge("up"), /<title>status: up<\/title>/);
  assert.match(statusBadge("up"), /#44cc11/);
  assert.match(statusBadge("down", "API"), /<title>API: down<\/title>/);
  assert.match(statusBadge("down"), /#e05d44/);
  assert.match(statusBadge("paused"), /#9f9f9f/);
});

void test("uptime badges color by threshold and say when there is no data", () => {
  assert.match(uptimeBadge(1, "30d uptime"), /<title>30d uptime: 100.00%<\/title>/);
  assert.match(uptimeBadge(0.999, "x"), /#44cc11/);
  assert.match(uptimeBadge(0.995, "x"), /#97ca00/);
  assert.match(uptimeBadge(0.96, "x"), /#dfb317/);
  assert.match(uptimeBadge(0.5, "x"), /#e05d44/);
  assert.match(uptimeBadge(null, "x"), /<title>x: no data<\/title>/);
});

void test("colors are shields.io names or hex, normalized to #rrggbb, and nothing else", () => {
  assert.equal(toBadgeColor("blue"), "#007ec6");
  assert.equal(toBadgeColor(" Red "), "#e05d44");
  assert.equal(toBadgeColor("4c1"), "#44cc11");
  assert.equal(toBadgeColor("#FF8800"), "#ff8800");

  // Anything else would land in an SVG attribute.
  for (const bad of ["", "ff88", "#ff88000", "rgb(0,0,0)", '"/><script>', "constructor", "red;"]) {
    assert.equal(toBadgeColor(bad), null, bad);
  }
});

void test("color and labelColor replace the backgrounds, with dark text on light ones", () => {
  const svg = statusBadge("down", "status", { color: "#ffffff", labelColor: "#000000" });

  assert.match(svg, /<rect width="\d+" height="20" fill="#000000"\/>/);
  assert.match(svg, /fill="#ffffff"\/><\/g>/);
  assert.doesNotMatch(svg, /#e05d44/);
  assert.match(svg, /y="14" fill="#333">down</);
  assert.match(svg, /y="14" fill="#fff">status</);
});

void test("styles change the shape: flat-square has square corners, for-the-badge is tall capitals", () => {
  assert.match(statusBadge("up"), /rx="3"/);
  assert.match(statusBadge("up", "status", { style: "flat-square" }), /rx="0"/);

  const svg = statusBadge("up", "api", { style: "for-the-badge" });

  assert.match(svg, /height="28"/);
  assert.match(svg, />API</);
  assert.match(svg, /font-weight="bold"[^>]*>UP</);
  // The title keeps the real text, and capitals drop the text shadow.
  assert.match(svg, /<title>api: up<\/title>/);
  assert.doesNotMatch(svg, /fill-opacity/);
});
