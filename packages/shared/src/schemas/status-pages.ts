// Public status pages: the admin form input. Client-safe: Zod only.
import { z } from "zod";

// Lowercase words joined by single hyphens, so the slug is safe as one URL path segment.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const statusPageInputSchema = z
  .object({
    slug: z.string().trim().max(64).regex(SLUG, "Use lowercase letters, numbers and hyphens, e.g. acme-status"),
    title: z.string().trim().min(1, "Enter a title").max(100),
    description: z.string().trim().max(500),
    isPublished: z.boolean(),
    // Display order is array order.
    monitors: z
      .array(z.object({ monitorId: z.uuid(), displayName: z.string().trim().min(1, "Enter a public name").max(100) }))
      .max(50, "At most 50 monitors"),
  })
  .superRefine((input, ctx) => {
    if (new Set(input.monitors.map((monitor) => monitor.monitorId)).size !== input.monitors.length) {
      ctx.addIssue({ code: "custom", path: ["monitors"], message: "Each monitor can only be added once" });
    }
  });

export type StatusPageInput = z.infer<typeof statusPageInputSchema>;

export const EMPTY_STATUS_PAGE: StatusPageInput = { slug: "", title: "", description: "", isPublished: false, monitors: [] };
