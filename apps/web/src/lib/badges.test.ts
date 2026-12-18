import assert from "node:assert/strict";
import { test } from "node:test";
import { renderBadge, statusBadge, textWidth, uptimeBadge } from "./badges";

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
