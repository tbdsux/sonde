---
title: Status pages
description: Publish a public page with the live status, uptime and incidents of the monitors you choose.
sidebar:
  order: 4
---

A status page is a public page at `/status/<slug>` that shows your users whether your services are up. You choose
which monitors and resources it shows and the name each one appears under.

## Create a page

Status pages are managed from the **Sharing** tab of a monitor's page. Under **Status pages** you can create a new
page (with this monitor already on it), add the monitor to an existing page, or open a page in the editor.

| Field | |
| :-- | :-- |
| Slug | The page's address: lowercase letters, numbers and single hyphens, up to 64 characters, e.g. `acme-status`. Each slug can only be used once. |
| Title | Shown at the top of the page. |
| Description | Optional, up to 500 characters. |
| Published | Off: a draft, only visible to signed-in users. On: anyone with the link can see it. |
| Monitors | Up to 50 monitors or resources, each with a **public name**. Reorder them with the arrows; that is the order on the page. |

## What visitors see

- Each monitor or resource under its public name, with its current status.
- Uptime and uptime bars over the range the visitor picks: 24 hours, 7, 30 or 90 days (the default).
- Incidents of the last 90 days, plus any still ongoing, with start time and duration.

Visitors never see a resource's target URL or host, internal names, or check errors. A **monitor** shows as one line;
its resources stay hidden, and their incidents appear under the monitor's public name.

The page refreshes itself every minute.

## Limits and behavior

- Each visitor can load a page 60 times a minute. Visitors are told apart by the `X-Real-IP` header that the bundled
  nginx sets. Without nginx in front, all visitors share one limit. With another proxy in front of nginx (Cloudflare,
  a load balancer), nginx sees that proxy's address unless you configure nginx's `real_ip` module.
- If ClickHouse is down, the page still shows live status and incidents, just without uptime and bars.
- A draft or a slug that doesn't exist shows "There is no status page at this address".
