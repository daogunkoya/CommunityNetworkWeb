# Production host steps for live-audit P1 items

These steps are documentation only. Do not apply them until QA has reviewed the pull request. Do not change live DNS, certificates, nginx, or production data from this branch.

Public IP of the apex today: `13.43.192.8`. DNS is on AWS Route 53 (`ns-815.awsdns-37.net`).

## 1. www.matchgrinder.com

Current state: public DNS returns NXDOMAIN for `www`. The Let's Encrypt certificate SAN is only `matchgrinder.com`. HTTPS to the origin with SNI `www.matchgrinder.com` fails. HTTP with Host `www` returns nginx 404.

### DNS (Route 53 hosted zone for matchgrinder.com)

Create one of:

| Name | Type | Value | TTL |
|---|---|---|---|
| `www` | A | `13.43.192.8` | 300 |
| `www` | CNAME | `matchgrinder.com` | 300 |

Use the A record if you want `www` to keep working even if the apex record type changes. Do not create an AAAA record unless the host has IPv6.

Confirm:

```bash
dig +short www.matchgrinder.com A
# expect 13.43.192.8, or the apex address if you used a CNAME
```

### Certificate

After DNS answers, expand the existing Let's Encrypt certificate so the SAN includes both names:

```bash
sudo certbot certonly --nginx --cert-name matchgrinder.com \
  -d matchgrinder.com -d www.matchgrinder.com --expand
```

Confirm:

```bash
echo | openssl s_client -connect matchgrinder.com:443 -servername www.matchgrinder.com 2>/dev/null \
  | openssl x509 -noout -ext subjectAltName
# expect DNS:matchgrinder.com, DNS:www.matchgrinder.com
```

### nginx

Install the prepared files from this repo (after QA). Follow `docs/www-domain-runbook.md` for DNS, certificate expand, and enabling the gated HTTPS www block.

1. Copy `deploy/nginx/matchgrinder-security-headers.conf` to `/etc/nginx/snippets/matchgrinder-security-headers.conf`.
2. Replace the live site config with `deploy/nginx/matchgrinder.conf`. Leave the HTTPS www server block commented until the certificate SAN includes `www.matchgrinder.com`.
3. `sudo nginx -t && sudo systemctl reload nginx`.

Expected after the prepared config is loaded, and before the HTTPS www block is enabled:

- `http://www.matchgrinder.com/` → `301` `https://matchgrinder.com/` once DNS answers
- `http://matchgrinder.com/` → `301` `https://matchgrinder.com/`
- Unknown routes still return HTTP 404
- `GET /api` still returns `301` to `/api/`

After the runbook certificate expand and uncomment steps:

- `https://www.matchgrinder.com/games` → `301` `https://matchgrinder.com/games`

## 2. Compress JS and CSS

The prepared apex server enables gzip for `application/javascript` and `text/css`, and `gzip_static` so precompressed `.gz` files from the web build can be served.

The production build writes `.gz` (and `.br` when the `brotli` CLI exists) next to hashed assets.

Brotli on the host is optional. Ubuntu nginx 1.24 does not load brotli unless `libnginx-mod-http-brotli-filter` and `libnginx-mod-http-brotli-static` are installed. See `deploy/nginx/brotli.optional.conf`. Do not add brotli directives until `nginx -t` succeeds with the module loaded.

Confirm after reload:

```bash
curl -sI -H 'Accept-Encoding: gzip' https://matchgrinder.com/assets/<hashed>.js | grep -i content-encoding
curl -sI -H 'Accept-Encoding: gzip' https://matchgrinder.com/assets/<hashed>.css | grep -i content-encoding
```

## 3. Security headers

The snippet adds HSTS (`max-age=300`), CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`.

CSP allows Google Identity Services (`accounts.google.com`, `apis.google.com`, `www.gstatic.com`) and the Lindy widget (`api.lindy.ai`, `chat.lindy.ai`, `*.lindy.ai`). After the first successful HTTPS week, raise HSTS max-age in a later change. Do not add `includeSubDomains` or `preload` until www HTTPS is confirmed.

Confirm Google sign-in still opens after the header change.

## 4. Admin reports API change (separate repo)

The web page calls `GET /api/reports`. On CommunityAppApi `refactor/core-systems` at `a77f627`, `ReportController::index` eager-loads:

```php
'reporter:id,name,first_name,last_name,email,profile_picture'
```

The `users` table in that revision has `first_name` and `last_name` and no `name` column. Selecting `users.name` makes the admin list fail. The web UI now leaves the loading state and shows the error, but the list stays empty until the API stops selecting `name`.

Required API change (do not apply from this web repo):

```php
$reports = \App\Models\Report::with([
    'reporter:id,first_name,last_name,email,profile_picture',
    'reportable',
])->orderBy('created_at', 'desc')->paginate(20);
```

Keep the JSON shape `{ success: true, data: { data: [ ... ], current_page, last_page, total } }`. The web client also accepts a bare array in `data`.

## 5. What this pull request does not do

- Merge or deploy
- Change Route 53, certificates, or the live nginx process
- Rotate the admin password
- Delete QA TEST records or other users' content
