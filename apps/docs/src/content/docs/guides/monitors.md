---
title: Monitors
description: Monitors and the HTTP, TCP and heartbeat resources they check, their settings, retries and SSL expiry alerts.
sidebar:
  order: 1
---

A monitor is one thing Sonde watches, such as a service or a site. Its **resources** are what Sonde checks: the API, the
database and the queue of one service, for example. A monitor is down when any of its resources is down. There are
three types of resource:

| Type | Target | Up when |
| :-- | :-- | :-- |
| **HTTP** | An `http://` or `https://` URL | The status code is one of the expected codes and, if set, the body contains the keyword. |
| **TCP** | `host:port`, e.g. `db.example.com:5432` or `[2001:db8::1]:22` | The TCP handshake completes. |
| **Heartbeat** | None: Sonde gives you a ping URL | A ping arrives at least once per interval. |

The type can't be changed after the resource is created.

## Creating and editing

**Monitors → New monitor** asks for a name and the monitor's alert channels. On the monitor's page, **Add resource** asks for the resource's name,
type, target, interval and, for HTTP, method, plus headers and body for `POST`, `PUT` and `PATCH`. Everything else is
on the resource's edit sheet once it exists. Only admins can create, edit, pause or delete monitors and resources;
viewers can look.

| Setting | Types | Default | Notes |
| :-- | :-- | :-- | :-- |
| Check every (seconds) | HTTP, TCP | 300 | 1 to 86 400. |
| Expected ping every (seconds) | Heartbeat | 300 | 30 to 86 400. |
| Timeout (ms) | HTTP, TCP | 10 000 | 1 000 to 60 000. |
| Retries before alerting | HTTP, TCP, Heartbeat | 2 | 0 to 10. See [Retries](#retries). |
| Method | HTTP | `GET` | `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`. |
| Expected status codes | HTTP | `200-299` | Codes and ranges, comma-separated, e.g. `200-299,301`. |
| Keyword | HTTP | empty | Text the response body must contain. Case-sensitive; only the first 1 MB is read. Not with `HEAD`, whose responses have no body. |
| Headers | HTTP | empty | One `Name: value` per line. Stored encrypted. |
| Body | HTTP | empty | Sent as-is with the request. |
| SSL expiry alerts | HTTP | `14, 7` | Days before expiry, up to 5 values. Empty turns it off. See [SSL expiry](#ssl-certificate-expiry). |
| Alert channels | Monitors | none | Set on the monitor. Every one of its resources alerts these. |
| Tags | Monitors and all resources | none | Up to 20, shown in the monitor list. |

## HTTP resources

Each check opens a fresh connection, so DNS lookup, connect, TLS handshake and time to first byte are measured every
time. Requests send `User-Agent: Sonde uptime monitor` unless you set your own.

- **Redirects** are followed, up to 5. Every hop is checked against the [address rules](/self-hosting/security/#private-addresses-and-ssrf).
  If the expected codes include the redirect status itself (e.g. `301`), the redirect is not followed and counts as
  the answer.
- A `303`, or a `301`/`302` after a `POST`, turns into a `GET` without the body, like browsers do.
- Your custom headers are only sent to the original origin. A redirect to another host (or from `https` to `http`)
  drops them, so credentials in an `Authorization` header don't leak.

## TCP resources

Sonde resolves the host, connects, and counts the resource up as soon as the handshake completes. Nothing is sent.
Use it for databases, SSH, mail servers and anything else that isn't HTTP.

## Heartbeat resources

Heartbeats turn the check around: your job calls Sonde. Use them for cron jobs, backups and queue consumers, where
"it didn't run" is the failure.

After creating a heartbeat resource, its page and edit sheet show its **ping URL**:

```
https://sonde.example.com/api/heartbeat/<token>
```

Call it with `GET`, `POST` or `HEAD` when the job succeeds. For example, in a crontab:

```sh
*/15 * * * * /usr/local/bin/backup.sh && curl -fsS -m 10 --retry 3 https://sonde.example.com/api/heartbeat/<token> > /dev/null
```

- Once a minute, Sonde looks for heartbeats whose last ping (or creation, if never pinged) is older than the interval.
  Each of those sweeps counts as one failure, so **retries are extra minutes of grace**: with the default 2, a ping
  can be about two minutes late before the resource goes down.
- A ping marks the resource up and resolves an open incident.
- Pings sent while the resource is paused are still recorded, so resuming doesn't flag a healthy job as late.
- Sonde allows 60 pings per minute per token. See [HTTP endpoints](/reference/endpoints/#heartbeat-ping) for responses.

The token is the only secret in the URL: anyone who has it can ping the resource.

## Monitor status

A monitor is never checked itself and has no interval or retries of its own. Every resource belongs to one monitor,
and resources don't nest.

- **Alert channels** are set on the monitor, and its resources alert them. Alert titles name both, e.g.
  *Shop › API is down*, and so do incident lists.

- **Status**: down if any resource is down; otherwise up if any resource is up; paused if all resources are paused;
  otherwise pending. A monitor without resources is pending.
- **Uptime** is the average of its resources' uptime.
- Deleting a monitor deletes its resources and their incidents.
- On a [status page](/guides/status-pages/), a monitor is a single line under one public name. Its resources stay
  hidden unless you add one to the page itself.

Upgrading from a version without resources moves each existing monitor under a new monitor with the same name and
tags. Its checks, incidents, badges and status page entries stay as they were, and its alert channels move to the new
monitor. A monitor whose resources had different channels gets all of them.

## Badges

A badge is a small image with a monitor's or resource's live status, uptime, response time or certificate expiry,
for a README, a wiki or your own site:

```md
![status](https://sonde.example.com/api/badge/<monitor-id>/status)
![30d uptime](https://sonde.example.com/api/badge/<monitor-id>/uptime?range=30d)
![response time](https://sonde.example.com/api/badge/<monitor-id>/response)
![certificate](https://sonde.example.com/api/badge/<monitor-id>/cert)
```

Badges are off until an admin turns them on under **Sharing → Badges** on the monitor's or resource's page. The
card then shows each badge with a snippet to copy as Markdown, HTML or a plain URL, and lets you pick the style,
colors and labels with a live preview. Turning badges off again makes every embedded copy show "not found".

- **Status** shows up, down, paused or pending. A monitor shows its [monitor status](#monitor-status).
- **Uptime** shows the uptime over `range`: `24h`, `7d`, `30d` (the default) or `90d`. Without checks in the range it
  shows "no data".
- **Response time** shows the average of the last 24 hours' successful checks: green up to 500 ms, yellow up to
  1 s, orange above. A monitor averages its resources. Heartbeats have none.
- **Certificate** shows the whole days until the `https://` target's certificate expires, from the last check that
  read it: green above 14 days, yellow above 7, then orange, and red "expired" once it has run out. A monitor shows
  the resource whose certificate expires first. Plain HTTP and TCP show "no data".
- Add `label=` to change the left-hand text, e.g. `?label=API` or `?range=7d&label=API%20uptime`. Up to 64 characters.
- Add `style=` to change the shape: `flat` (the default), `flat-square` or `for-the-badge` (taller, in capitals).
- Add `color=` to replace the right-hand color, which otherwise follows the status or uptime, and `labelColor=` to
  replace the dark grey on the left. Use 3 or 6 hex digits (`4c1`, `ff8800`; a `#` must be written `%23`) or a
  shields.io name: `brightgreen`, `green`, `yellowgreen`, `yellow`, `orange`, `red`, `blue`, `grey`, `lightgrey`.
  Text turns dark on light colors. Error badges such as "not found" stay grey.
- On the status badge, add `upMessage=`, `downMessage=`, `pausedMessage=` or `pendingMessage=` to replace the text
  of that status, and `upColor=`, `downColor=`, `pausedColor=` or `pendingColor=` to replace its color, e.g.
  `?upMessage=operational&downMessage=outage&downColor=orange`. A status's own color beats `color=`.

Anyone with the link can see a badge, but it never shows the internal name, target or check errors. See
[HTTP endpoints](/reference/endpoints/#badges) for caching and limits.

## Retries

A failed HTTP or TCP check is not trusted at once. Sonde re-runs it 5 to 10 seconds later, up to **Retries before
alerting** times. The resource goes down, and an incident opens, only when every one of those checks fails: with the
default 2, the third failure in a row. One passing check resets the count.

Set retries to 0 to alert on the first failure.

## SSL certificate expiry

For `https://` resources, every check reads the server certificate's expiry date. When the days left drop to a
threshold, Sonde sends one SSL expiry alert to its monitor's channels.

- With `14, 7`, you get an alert at 14 days left and another at 7.
- Each threshold alerts once per certificate. When the certificate is renewed, the thresholds reset.
- An expired or invalid certificate fails the check itself (`tls_error`), which opens an incident.

## Pause, resume and check now

- **Pause** stops a resource's checks and alerts. A resource that was down keeps its incident open until it recovers.
  On a monitor, **Pause** pauses all its resources, and **Resume** (shown once all of them are paused) resumes all of
  them.
- **Resume** sets the resource to pending. HTTP and TCP resources are checked right away.
- **Check now** queues an immediate check of an active HTTP or TCP resource. If one is already queued, nothing more
  is added.

## Check results

Every check is stored with its status, status code, response time, timing breakdown and, when it failed, an error code
and message. See [Check error codes](/reference/check-errors/) for what each code means, and the
[Dashboard](/guides/dashboard/) for where they show up.
