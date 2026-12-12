// "Chrome on macOS" from a User-Agent header, for the sessions list. Order matters: Edge and Opera UAs also say Chrome,
// Chrome's also says Safari, iPhone's says "like Mac OS X" and Android's says Linux.
const BROWSERS = [
  ["Edge", /Edg(A|iOS)?\//],
  ["Opera", /OPR\//],
  ["Firefox", /Firefox\/|FxiOS\//],
  ["Chrome", /Chrome\/|CriOS\//],
  ["Safari", /Safari\//],
] as const;
const SYSTEMS = [
  ["iOS", /iPhone|iPad|iPod/],
  ["Android", /Android/],
  ["macOS", /Mac OS X/],
  ["Windows", /Windows/],
  ["ChromeOS", /CrOS/],
  ["Linux", /Linux/],
] as const;

export function describeUserAgent(userAgent: string | null) {
  if (!userAgent) {
    return "Unknown device";
  }

  const browser = BROWSERS.find(([, pattern]) => pattern.test(userAgent))?.[0];
  const system = SYSTEMS.find(([, pattern]) => pattern.test(userAgent))?.[0];

  if (browser && system) {
    return `${browser} on ${system}`;
  }

  // Not a browser (curl, a script): its product name, e.g. "curl/8.7.1" → "curl".
  return browser ?? system ?? userAgent.split(/[/\s]/)[0] ?? "Unknown device";
}
