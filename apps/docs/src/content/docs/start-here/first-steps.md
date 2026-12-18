---
title: First steps
description: Create the admin account, an alert channel, your first monitor and a status page.
sidebar:
  order: 2
---

This page assumes Sonde is running. If not, [install it first](/self-hosting/installation/).

## 1. Create the admin account

Open Sonde's URL (the `APP_URL` you set). On a fresh install it sends you to `/setup`, which asks for:

- **Name**, **email** and **password** (8 to 128 characters) of the first user. This user is the **superadmin**.
- **Instance name** and **default time zone** (e.g. `UTC` or `Europe/Berlin`), saved as instance settings.

`/setup` only works once. Sign-up is disabled: there is no other way to create an account.

## 2. Add an alert channel

Go to **Alerts → New channel** and pick a type: a webhook, a Discord webhook, a Telegram bot or an SMTP server. Use **Send test alert**
to check that it arrives. See [Alerts](/guides/alerts/) for each channel's fields.

## 3. Add a monitor

Go to **Monitors → New monitor**, name the service or site you want to watch and tick its **alert channels**. On its
page, **Add resource** for each thing to check. Pick a type, give it a name, a target and an interval:

- **HTTP**: a URL, e.g. `https://example.com/health`, and a method. `POST`, `PUT` and `PATCH` also take headers and a body.
- **TCP**: a host and port, e.g. `db.example.com:5432`.
- **Heartbeat**: no target. Sonde gives you a URL for your cron job to ping.

The monitor is down when any of its resources is down, and every resource alerts the monitor's channels. After
saving, open a resource and edit it to set the rest: expected status codes, keyword, headers, timeout, retries, SSL
expiry alerts and tags.

See [Monitors](/guides/monitors/) for every setting.

## 4. Publish a status page (optional)

On a monitor's page, under **Sharing → Status pages**, create a new page. Give it a title and an address (`slug`), add monitors
or resources under public names, and turn on **Published**. The page is live at `/status/<slug>`. See
[Status pages](/guides/status-pages/).
