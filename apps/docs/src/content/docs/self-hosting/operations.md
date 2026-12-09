---
title: Operations
description: HTTPS, upgrades, backups, logs and health checks for a running Sonde.
sidebar:
  order: 3
---

## HTTPS

Pick the setup that matches your server. In every case, set `APP_URL` to the `https://` URL: the API accepts only that
origin, and it makes the session cookie `Secure`.

| Your server | Setup |
| :-- | :-- |
| Nothing else uses ports 80 and 443 | [Bundled nginx serves HTTPS](#bundled-nginx-serves-https) |
| A host nginx already serves other sites | [Behind nginx on the same server](#behind-nginx-on-the-same-server) |
| Cloudflare Tunnel, a load balancer or another proxy terminates TLS | [Behind another proxy](#behind-another-proxy) |

### Bundled nginx serves HTTPS

Get a Let's Encrypt certificate with certbot on the host. Standalone mode needs port 80, so the hooks stop Sonde's
nginx, copy the certificate into `docker/nginx/certs/` and start nginx again. The examples assume Sonde is in
`/srv/sonde`:

```sh
sudo certbot certonly --standalone -d sonde.example.com \
  --pre-hook 'docker compose -f /srv/sonde/docker-compose.yml stop nginx' \
  --deploy-hook 'cp -L "$RENEWED_LINEAGE/fullchain.pem" "$RENEWED_LINEAGE/privkey.pem" /srv/sonde/docker/nginx/certs/' \
  --post-hook 'docker compose -f /srv/sonde/docker-compose.yml start nginx'
```

certbot saves the hooks and reruns them on every renewal, so nginx is down for a few seconds about every 60 days. Its
apt and snap packages install a timer that renews on their own. Check that renewal works:

```sh
sudo certbot renew --dry-run
```

Already have a certificate? Put `fullchain.pem` and `privkey.pem` in `docker/nginx/certs/` and skip certbot.

Then turn on TLS:

1. Copy `docker/nginx/tls.conf.example` to `docker/nginx/conf.d/tls.conf` and replace `sonde.example.com` with your
   domain in both places.
2. Set `APP_URL=https://sonde.example.com` in `.env`.
3. Apply it. nginx needs the restart to load the new file:

   ```sh
   docker compose up -d && docker compose restart nginx
   ```

Plain HTTP to your domain now redirects to HTTPS with a 308, which keeps heartbeat POSTs intact. The TLS config enables
HTTP/2 and HSTS.

### Behind nginx on the same server

Keep the host nginx on ports 80 and 443 and publish Sonde's nginx on loopback only. In `.env`:

```sh
SONDE_HTTP_PORT=127.0.0.1:8081
SONDE_HTTPS_PORT=127.0.0.1:8443
APP_URL=https://sonde.example.com
```

Move both ports: Docker publishes `SONDE_HTTPS_PORT` even though nothing listens there. Run `docker compose up -d`.

Get the certificate the way you do for your other sites, for example
`sudo certbot certonly --nginx -d sonde.example.com`. Then add a site at `/etc/nginx/sites-available/sonde` (or
`/etc/nginx/conf.d/sonde.conf` on systems without `sites-available`):

```nginx
upstream sonde {
    server 127.0.0.1:8081;
    keepalive 16;
}

server {
    listen 80;
    listen [::]:80;
    server_name sonde.example.com;
    # 308, not 301: keeps the method and body of heartbeat POSTs.
    return 308 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name sonde.example.com;

    ssl_certificate /etc/letsencrypt/live/sonde.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sonde.example.com/privkey.pem;
    add_header Strict-Transport-Security "max-age=31536000" always;

    location / {
        proxy_pass http://sonde;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        # $remote_addr, not $proxy_add_x_forwarded_for: drops whatever the client claimed.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable it:

```sh
sudo ln -s /etc/nginx/sites-available/sonde /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Then [trust the host nginx](#trust-the-proxy). The host nginx reaches Sonde through the Docker network's gateway:

```sh
docker network inspect sonde_default -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}'
```

Trusting the gateway is safe only while both ports are bound to `127.0.0.1`. `docker compose down` can recreate the
network with a new gateway, so check it again after one.

### Behind another proxy

When Cloudflare Tunnel, a load balancer or another proxy terminates TLS, point it at `SONDE_HTTP_PORT` and leave
`tls.conf` out: the proxy handles HTTPS and the redirect. Then [trust the proxy](#trust-the-proxy) with the address it
connects from. If you can't tell what that is, the first field of each line in `docker compose logs nginx` is the
address nginx sees.

For Cloudflare's proxy without a tunnel, trust each of
[Cloudflare's IP ranges](https://www.cloudflare.com/ips/) with its own `set_real_ip_from` line and use
`real_ip_header CF-Connecting-IP;`.

### Trust the proxy

Behind a proxy, nginx sees every visitor as the proxy. Everyone then shares one budget of 10 logins and 60 status page
views a minute. To use the visitor's real IP:

1. In `docker/nginx/nginx.conf`, uncomment the trusted-proxy block.
2. Set `set_real_ip_from` to the proxy's address.
3. `docker compose restart nginx`

Trust only the proxy: any address in `set_real_ip_from` can claim to be any visitor.

## Upgrades

```sh
git pull
docker compose up -d --build
```

`migrate` runs on every `up` and applies only new migrations. The worker drains running jobs for up to 30 seconds
when it stops.

## Backups

| Volume | Holds |
| :-- | :-- |
| `postgres-data` | Users, monitors, channels, incidents and status pages. Back this up. |
| `clickhouse-data` | Check history behind uptime and charts. |

Keep `.env` too: without `APP_ENCRYPTION_KEY`, a restored database can't decrypt monitor headers and channel
settings.

A logical dump of the app database:

```sh
docker compose exec postgres pg_dump -U sonde sonde_app > sonde_app.sql
```

## Logs

```sh
docker compose logs -f worker dashboard
```

Logs are JSON lines. Set `LOG_LEVEL=debug` to see a line for every check.

## Health checks

| Service | Check | Healthy when |
| :-- | :-- | :-- |
| dashboard | `GET /api/health` | Postgres and ClickHouse both answer. |
| worker | `GET :3001/healthz` (internal) | The job queue and Postgres both answer. |
| nginx | `GET /nginx-health` | nginx is serving. |

Docker restarts crashed containers (`restart: unless-stopped`), but plain Compose does not restart a container just
because its health check fails.

## Rate limits

nginx limits per client IP:

| Path | Limit |
| :-- | :-- |
| Login and `/setup` | 10 requests a minute, bursts of 5. |
| `/api/heartbeat/` | 10 requests a second, bursts of 20. |

Behind those, the app allows 5 login attempts a minute per visitor and email address (30 per email address across
all visitors), 60 pings a minute per heartbeat token, and 60 status page views a minute per visitor. Behind a proxy,
[trust it](#trust-the-proxy) or all visitors share these limits.
