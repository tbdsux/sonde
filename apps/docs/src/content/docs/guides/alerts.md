---
title: Alerts
description: Notification channels (Webhook, Discord, Telegram, SMTP), what triggers an alert, and how delivery is retried.
sidebar:
  order: 2
---

Alerts go out through **notification channels**. You create channels under **Alerts → New channel**, then link them
to monitors when you create one or on its edit sheet (**Alert channels**). A monitor's resources alert only the
channels linked to that monitor, and only the enabled ones.

Channel settings, including tokens, passwords and webhook URLs, are stored encrypted with `APP_ENCRYPTION_KEY`.

## What sends an alert

| Event | Title | When |
| :-- | :-- | :-- |
| `incident_opened` | *&lt;monitor&gt; › &lt;resource&gt; is down* | The resource failed past its retries and an incident opened. |
| `incident_resolved` | *&lt;monitor&gt; › &lt;resource&gt; is back up* | The next check passed (or a heartbeat ping arrived). Includes how long it was down. |
| `ssl_expiry` | *Certificate for &lt;monitor&gt; › &lt;resource&gt; expires in N days* | An HTTPS certificate reached one of the resource's [SSL thresholds](/guides/monitors/#ssl-certificate-expiry). |
| `test` | *Test alert from Sonde* | You pressed **Send test alert** on a channel. |

Alerts are sent when the state changes, not on every failed check: a resource that stays down sends one alert.

## Channel types

### Webhook

| Field | |
| :-- | :-- |
| Webhook URL | An `http://` or `https://` URL. |

Sonde sends a `POST` with a JSON body. See [Webhook payload](/reference/webhook-payload/) for its shape.

### Discord

| Field | |
| :-- | :-- |
| Discord webhook URL | From *Server Settings → Integrations → Webhooks* in Discord. Must be `https://`. |

Each alert is one embed, colored by event: red when down, green when back up, amber for SSL expiry, blue for tests.
Mentions are turned off, so a monitor name can never ping `@everyone`.

### Telegram

| Field | |
| :-- | :-- |
| Bot token | From [@BotFather](https://t.me/BotFather), e.g. `123456:ABC…`. |
| Chat id | A numeric id (groups and channels are negative, e.g. `-1001234567890`) or `@channelname`. |

Add the bot to the group or channel first. Messages are plain text.

### SMTP email

| Field | |
| :-- | :-- |
| SMTP host, Port | Your mail server. Port defaults to 587. |
| Implicit TLS | On for port 465. Off uses STARTTLS when the server offers it (587, 25). |
| Username, Password | Optional. With a username and implicit TLS off, the server must offer STARTTLS, or Sonde refuses to send the password. |
| From | The sender address. |
| To | One or more addresses, comma-separated. |

The subject is `[Sonde] <title>`.

## Enable, disable and test

- A **disabled** channel gets no alerts but stays linked to its monitors. **Send test alert** still works on it.
- **Send test alert** queues a test message through the same delivery path as real alerts, including retries.

## Delivery and retries

- Each event becomes one job per linked, enabled channel, so one broken channel doesn't hold up the others.
- A failed delivery is retried up to **5 attempts** in total, after 30 s, 1 min, 2 min and 4 min.
- Failures that retrying can't fix stop at once: a `3xx` or `4xx` reply (except `408` and `429`), an SMTP `5xx`
  reply, or a [blocked address](/self-hosting/security/#private-addresses-and-ssrf).
- HTTP channels time out after 10 seconds and don't follow redirects. A webhook URL that moved needs updating.
- Every incident alert that was delivered is logged on the incident's timeline.

## Channels on your LAN

Webhooks and SMTP servers on private addresses (a LAN mail relay, a webhook on your home server, Mailpit in dev) are
blocked unless `ALLOW_PRIVATE_NETWORK_PROBES=true`. See [Security](/self-hosting/security/#private-addresses-and-ssrf).
