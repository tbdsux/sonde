// @ts-check
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    starlight({
      title: "Sonde",
      description: "Self-hosted uptime monitoring: monitors, status pages, incidents and alerts.",
      favicon: "/favicon.svg",
      // PNG for browsers without SVG favicons; `sizes` keeps the others on the SVG.
      head: [{ tag: "link", attrs: { rel: "icon", href: "/favicon.png", sizes: "32x32" } }],
      customCss: ["@fontsource-variable/geist", "@fontsource-variable/geist-mono", "./src/styles/theme.css"],
      components: {
        Hero: "./src/components/Hero.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
      },
      sidebar: [
        { label: "Start here", items: [{ autogenerate: { directory: "start-here" } }] },
        { label: "Guides", items: [{ autogenerate: { directory: "guides" } }] },
        { label: "Self-hosting", items: [{ autogenerate: { directory: "self-hosting" } }] },
        { label: "Reference", items: [{ autogenerate: { directory: "reference" } }] },
        { label: "Development", items: [{ autogenerate: { directory: "development" } }] },
      ],
    }),
  ],
});
