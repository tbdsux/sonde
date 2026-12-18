---
title: Webhook payload
description: The JSON body Sonde POSTs to webhook channels.
sidebar:
  order: 1
---

A webhook channel receives a `POST` with `Content-Type: application/json` and the `User-Agent` header
`Sonde uptime monitor`. Reply with any `2xx` status. See [Alerts → Delivery](/guides/alerts/#delivery-and-retries)
for timeouts and retries.

## Fields

| Field | Type | Description |
| :-- | :-- | :-- |
| `event` | string | `incident_opened`, `incident_resolved`, `ssl_expiry` or `test`. |
| `title` | string | One line, e.g. `Shop › API is down`: the monitor, then the resource. |
| `text` | string | Details, lines separated by `\n`. |
| `monitor` | object or `null` | The resource: `{ id, name, target }`. `null` for `test`. `target` is the URL or `host:port`, or `"heartbeat"`. |
| `incidentId` | string or `null` | The incident's UUID for incident events, otherwise `null`. |
| `occurredAt` | string | ISO 8601 time: when the incident started or resolved, or when the alert was made. |

Each retry rebuilds the body from the database. To deduplicate incident alerts, use `event` + `incidentId`.

## Examples

### `incident_opened`

```json
{
  "event": "incident_opened",
  "title": "Shop › API is down",
  "text": "Cause: Expected 200-299, got 503\nTarget: https://api.example.com/health\nSince: 2026-12-09T10:15:00.000Z",
  "monitor": {
    "id": "01938a7e-5c2a-7c1b-9a4e-2f6d8b0c1e3a",
    "name": "API",
    "target": "https://api.example.com/health"
  },
  "incidentId": "01938a80-1b4f-7d2e-8c3a-4e5f6a7b8c9d",
  "occurredAt": "2026-12-09T10:15:00.000Z"
}
```

### `incident_resolved`

```json
{
  "event": "incident_resolved",
  "title": "Shop › API is back up",
  "text": "Down for 4m 12s\nTarget: https://api.example.com/health\nCause was: Expected 200-299, got 503",
  "monitor": {
    "id": "01938a7e-5c2a-7c1b-9a4e-2f6d8b0c1e3a",
    "name": "API",
    "target": "https://api.example.com/health"
  },
  "incidentId": "01938a80-1b4f-7d2e-8c3a-4e5f6a7b8c9d",
  "occurredAt": "2026-12-09T10:19:12.000Z"
}
```

### `ssl_expiry`

```json
{
  "event": "ssl_expiry",
  "title": "Certificate for Shop › API expires in 14 days",
  "text": "Target: https://api.example.com/health\nRenew the TLS certificate before it expires.",
  "monitor": {
    "id": "01938a7e-5c2a-7c1b-9a4e-2f6d8b0c1e3a",
    "name": "API",
    "target": "https://api.example.com/health"
  },
  "incidentId": null,
  "occurredAt": "2026-12-09T08:00:00.000Z"
}
```

### `test`

```json
{
  "event": "test",
  "title": "Test alert from Sonde",
  "text": "If you can read this, the \"On-call\" channel works.",
  "monitor": null,
  "incidentId": null,
  "occurredAt": "2026-12-09T09:00:00.000Z"
}
```
