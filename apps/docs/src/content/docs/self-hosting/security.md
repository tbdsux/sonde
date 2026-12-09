---
title: Security
description: Accounts and roles, secrets at rest, private address blocking and what is public.
sidebar:
  order: 4
---

## Accounts and roles

The only account is created on `/setup` the first time Sonde starts. Sign-up is disabled.

| Role | Can |
| :-- | :-- |
| `superadmin` | Everything. The account created on `/setup`. |
| `admin` | Create, edit, pause and delete monitors, channels and status pages; acknowledge incidents; send test alerts. |
| `viewer` | See everything, change nothing. Any unknown role is treated as a viewer. |

There is no user management screen yet, so `admin` and `viewer` accounts can't be created from the dashboard.

Sign-in is email and password; passwords are hashed with scrypt. A session is a random token in an `HttpOnly`,
`SameSite=Lax` cookie, and the database stores only its SHA-256 hash. Sessions last 7 days and extend while in use.
API calls are only accepted from the origin in `APP_URL`.

## Secrets at rest

Monitor request headers (often `Authorization` tokens) and every channel's settings (webhook URLs, bot tokens, SMTP
passwords) are encrypted with AES-256-GCM using `APP_ENCRYPTION_KEY`. Only admins get them back, decrypted, to edit
them; viewers and status pages never see them, and they are kept out of the logs.

Keep `APP_ENCRYPTION_KEY` with your backups. There is no key rotation: a new key makes the stored values unreadable.

## Private addresses and SSRF

Monitors and alert channels make Sonde connect to addresses users type in. To stop that from reaching internal
services, every probe and every webhook or SMTP delivery:

1. Resolves the host name first.
2. Refuses if **any** of the resolved addresses is blocked, so a name can't hide a private address behind a public one.
3. Connects to exactly the address it checked, so DNS can't change between the check and the connection.
4. Repeats this for every redirect.

A refused target fails with the error code `ssrf_blocked`.

**Blocked unless `ALLOW_PRIVATE_NETWORK_PROBES=true`:**

- IPv4: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`,
  `192.0.0.0/24`, `192.168.0.0/16`, `198.18.0.0/15`, `224.0.0.0/4`, `240.0.0.0/4`
- IPv6: `::`, `::1`, `64:ff9b::/96`, `fc00::/7`, `fe80::/10`, `fec0::/10`, `ff00::/8`
- IPv4-mapped IPv6 addresses (`::ffff:127.0.0.1`) are checked against the IPv4 rules.

**Always blocked**, even with private probes allowed: cloud metadata endpoints `169.254.169.254`, `169.254.170.2`,
`169.254.170.23`, `100.100.100.200`, `192.0.0.192` and `fd00:ec2::254`.

## What is public

Without signing in, anyone can reach:

| Path | What |
| :-- | :-- |
| `/login`, `/setup` | Sign in. `/setup` only works before the first account exists. |
| `/status/<slug>` | Published status pages. Only public names, status, uptime and incident times. |
| `/api/heartbeat/<token>` | Heartbeat pings. The token is the secret. |
| `/api/health` | Whether Postgres and ClickHouse answer. No other details. |
