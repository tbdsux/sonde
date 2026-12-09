---
title: Check error codes
description: What each error code on a failed check means and where to look.
sidebar:
  order: 2
---

A failed check stores an error code and a message. The code shows in the check log and groups the
**Failures by cause** chart; the message becomes the incident's cause.

| Code | Types | Meaning | Example message |
| :-- | :-- | :-- | :-- |
| `status_mismatch` | HTTP | The final status code isn't in **Expected status codes**. | `Expected 200-299, got 503` |
| `keyword_mismatch` | HTTP | The first 1 MB of the body doesn't contain the **Keyword**. | `Body does not contain "ok"` |
| `timeout` | HTTP, TCP | No answer within **Timeout**, DNS lookup included. | `Timed out` |
| `dns_error` | HTTP, TCP | The host name doesn't resolve. | `getaddrinfo ENOTFOUND api.example.com` |
| `tls_error` | HTTP | The TLS handshake failed: expired, self-signed or wrong-host certificate. | `certificate has expired` |
| `connection_error` | HTTP, TCP | Anything else: connection refused or reset, a redirect to a non-HTTP scheme. | `connect ECONNREFUSED 203.0.113.7:443` |
| `ssrf_blocked` | HTTP, TCP | The host resolves to a [blocked address](/self-hosting/security/#private-addresses-and-ssrf). | `db.internal resolves to blocked address 10.0.0.5` |
| `heartbeat_missed` | Heartbeat | No ping within the interval plus grace period. | `No ping since 2026-12-09T10:00:00.000Z` |

## Tips

- **`ssrf_blocked` on a LAN target**: set `ALLOW_PRIVATE_NETWORK_PROBES=true`.
- **`tls_error` on an internal service with a private CA**: Sonde verifies certificates against Node.js's built-in
  CA list and has no option to skip verification. Monitor it over TCP instead, or over plain HTTP.
- **`status_mismatch` with a `3xx`**: Sonde stopped following redirects after 5, or the redirect had no `Location`.
  Point the monitor at the final URL, or add the code to **Expected status codes**.
