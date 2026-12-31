# www.matchgrinder.com runbook

These steps are for Daniel to apply on the production host and in Route 53. This repository change does not deploy nginx, issue certificates, or edit DNS.

Do not merge this into a live change window until QA has reviewed the pull request. Keep Google sign-in working after any nginx reload: `Continue with Google` on `https://matchgrinder.com/signin` must still load.

Placeholders below are names and public values only. Do not paste API keys, certificate private keys, AWS secret access keys, or session tokens into tickets, chat, or this file.

## Current state

- Apex: `matchgrinder.com` resolves to the production server `13.43.192.8`.
- `www.matchgrinder.com` does not resolve to that server today.
- The Let's Encrypt certificate at `/etc/letsencrypt/live/matchgrinder.com/` covers `matchgrinder.com` only.
- Prepared nginx config: `deploy/nginx/matchgrinder.conf`.
- HTTP `www` already 301-redirects to `https://matchgrinder.com$request_uri` once DNS reaches the host.
- The HTTPS `www` server block in that file is commented out so `nginx -t` and a reload stay safe while the certificate still lacks `www`.

## Deploying this config before the www certificate step

Deploying `deploy/nginx/matchgrinder.conf` before the www certificate is expanded leaves the HTTPS `www` server block commented out. In that state there is **no HTTPS www redirect**.

Once DNS points `www.matchgrinder.com` at the server, `https://www.matchgrinder.com` is then handled by the default HTTPS apex server. That request serves the site with **HTTP 200** instead of **301-redirecting** to `https://matchgrinder.com`. HTTP `www` still 301-redirects.

Do DNS, `certbot --expand`, and enabling the HTTPS www block **in one sitting**. Do not leave `www` resolving to the host while the HTTPS www block is still commented.

## 1. Route 53 record

In the public hosted zone for `matchgrinder.com`, create **one** of:

| Name | Type | Value | TTL |
|---|---|---|---|
| `www` | A | `13.43.192.8` | 300 |
| `www` | CNAME | `matchgrinder.com` | 300 |

An alias A/AAAA record to the apex is also fine if the zone already uses alias records for `matchgrinder.com`. Prefer the A record to `13.43.192.8` if you want `www` to keep working even if the apex record type changes later.

Do not create an AAAA record unless the host has IPv6. Do not change the apex A record as part of this work.

If you use the AWS CLI, keep credentials in the local AWS profile or instance role. Do not put access keys in the command line history if you can avoid it:

```bash
# Example only. Use the hosted zone ID from the Route 53 console.
# HOSTED_ZONE_ID=ZXXXXXXXXXXXXX

aws route53 change-resource-record-sets \
  --hosted-zone-id HOSTED_ZONE_ID \
  --change-batch '{
    "Comment": "Point www.matchgrinder.com at the production apex host",
    "Changes": [{
      "Action": "UPSERT",
      "ResourceRecordSet": {
        "Name": "www.matchgrinder.com",
        "Type": "A",
        "TTL": 300,
        "ResourceRecords": [{ "Value": "13.43.192.8" }]
      }
    }]
  }'
```

CNAME equivalent:

```bash
aws route53 change-resource-record-sets \
  --hosted-zone-id HOSTED_ZONE_ID \
  --change-batch '{
    "Comment": "Alias www.matchgrinder.com to the apex name",
    "Changes": [{
      "Action": "UPSERT",
      "ResourceRecordSet": {
        "Name": "www.matchgrinder.com",
        "Type": "CNAME",
        "TTL": 300,
        "ResourceRecords": [{ "Value": "matchgrinder.com" }]
      }
    }]
  }'
```

## 2. Verify DNS propagation

Wait until public resolvers return the production address. TTL 300 means most caches expire within about five minutes; some resolvers take longer.

```bash
dig +short www.matchgrinder.com A
# expect: 13.43.192.8
# if you used a CNAME, dig may print matchgrinder.com. and then 13.43.192.8

dig +short www.matchgrinder.com A @8.8.8.8
dig +short www.matchgrinder.com A @1.1.1.1

# Confirm the name is no longer NXDOMAIN
dig www.matchgrinder.com A | grep -E 'status:|ANSWER:'
```

Optional HTTP check after DNS answers, before the certificate covers www:

```bash
curl -sI http://www.matchgrinder.com/games
# expect: HTTP/1.1 301
# expect: Location: https://matchgrinder.com/games
# The Server header should not include an nginx version after this config is loaded.
```

Until the certificate covers `www` **and** the HTTPS www block is enabled, do not treat HTTPS `www` as redirected. After DNS answers and before that block is enabled, `https://www.matchgrinder.com` can serve the apex site with HTTP 200.

Complete sections 3 and 4 in the same sitting as this DNS change.

## 3. Expand the Let's Encrypt certificate

SSH to the production host. Confirm the current certificate names first:

```bash
sudo openssl x509 -in /etc/letsencrypt/live/matchgrinder.com/fullchain.pem -noout -ext subjectAltName
# today expect only: DNS:matchgrinder.com
```

The live nginx config is managed by Certbot (`--nginx`). Expand the existing lineage so the SAN includes both names:

```bash
sudo certbot --nginx -d matchgrinder.com -d www.matchgrinder.com --expand
```

`certonly` equivalent, matching a setup that already stores the lineage as `matchgrinder.com`:

```bash
sudo certbot certonly --nginx --cert-name matchgrinder.com \
  -d matchgrinder.com -d www.matchgrinder.com --expand
```

Use `--nginx` because the current certificate paths in nginx are the Certbot nginx plugin paths. Do not switch to standalone unless nginx is stopped; standalone needs port 80.

Confirm the expanded SAN:

```bash
sudo openssl x509 -in /etc/letsencrypt/live/matchgrinder.com/fullchain.pem -noout -ext subjectAltName
# expect: DNS:matchgrinder.com, DNS:www.matchgrinder.com

echo | openssl s_client -connect matchgrinder.com:443 -servername matchgrinder.com 2>/dev/null \
  | openssl x509 -noout -ext subjectAltName
```

If Certbot rewrites the apex server block, re-check that `deploy/nginx/matchgrinder.conf` settings you care about are still present (`server_tokens off`, `/assets/` cache rules, `/api` handling) before the next reload.

## 4. Enable the www HTTPS server block immediately after certbot

**Immediately after `certbot --expand` succeeds**, uncomment the HTTPS `www.matchgrinder.com` server block. Do not stop after the certificate step. The very next actions are: uncomment the block, then `sudo nginx -t`, then reload.

The prepared config (with the HTTPS www block still commented) should already be live before certbot. If it is not, install it first, reload, then run certbot, then uncomment:

- `deploy/nginx/matchgrinder-security-headers.conf` → `/etc/nginx/snippets/matchgrinder-security-headers.conf`
- `deploy/nginx/matchgrinder.conf` → the live site config (often `/etc/nginx/sites-available/` or `/etc/nginx/conf.d/`)

Then, as soon as the certificate SAN includes `www.matchgrinder.com`:

1. Edit the live copy and uncomment the HTTPS `www.matchgrinder.com` server block. Leave the HTTP `www` redirect in place.
2. Test and reload straight away:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

`nginx -t` must succeed before reload. If it fails, do not reload; fix the config or restore the previous file.

Until that uncomment, `nginx -t` and reload stay safe, but HTTPS `www` does not 301-redirect. After DNS points `www` at the server, leaving the block commented means `https://www.matchgrinder.com` serves the site with HTTP 200. Enable the block in the same sitting as DNS and `certbot --expand`.

## 5. Verification curls

```bash
# HTTP apex
curl -sI http://matchgrinder.com/ | grep -Ei 'HTTP/|Location:|Server:'
# expect 301 to https://matchgrinder.com/
# Server should not include an nginx version

# HTTP www
curl -sI http://www.matchgrinder.com/games | grep -Ei 'HTTP/|Location:|Server:'
# expect 301 to https://matchgrinder.com/games

# HTTPS www
curl -sI https://www.matchgrinder.com/games | grep -Ei 'HTTP/|Location:'
# expect 301 to https://matchgrinder.com/games

curl -sI https://www.matchgrinder.com/signin?next=%2Fgames | grep -Ei 'HTTP/|Location:'
# expect 301 to https://matchgrinder.com/signin?next=%2Fgames

# Apex still serves the app
curl -sI https://matchgrinder.com/signin | grep -Ei 'HTTP/|Cache-Control:'
# expect 200 and Cache-Control: no-cache

# Missing hashed asset must 404 and must not be cached for a year
curl -sI https://matchgrinder.com/assets/nope.js | grep -Ei 'HTTP/|Cache-Control:'
# expect 404
# expect Cache-Control: no-store
# must not include max-age=31536000 or immutable

# A real hashed asset from the current build should still cache
# Replace HASHED.js with a filename from dist/assets after a production build
curl -sI https://matchgrinder.com/assets/HASHED.js | grep -Ei 'HTTP/|Cache-Control:'
# expect 200 and Cache-Control: public, max-age=31536000, immutable

# Google sign-in page still loads
curl -sI https://matchgrinder.com/signin | grep -E 'HTTP/'
```

Then open `https://matchgrinder.com/signin` in a browser and confirm **Continue with Google** is present. New Google accounts still need a date of birth and must be at least 13.

## 6. Rollback

If HTTPS www misbehaves, restore the previous safe state without touching the apex site:

1. Comment out the HTTPS `www.matchgrinder.com` server block again.
2. `sudo nginx -t && sudo systemctl reload nginx`.
3. Apex HTTPS should continue to serve `https://matchgrinder.com/`.

If the certificate expand caused nginx to fail:

```bash
# List lineages; do not print private keys
sudo certbot certificates

# Roll nginx back to the last known-good site file, then:
sudo nginx -t && sudo systemctl reload nginx
```

If DNS must be withdrawn:

- Delete or revert the Route 53 `www` record.
- Confirm `dig +short www.matchgrinder.com A` no longer returns `13.43.192.8`.

Leave the apex A record, apex certificate files, and Google sign-in config unchanged during rollback.

To restore the previous certificate names only if expand itself broke TLS, use Certbot's existing lineage and nginx backup from the expand run. Do not delete `/etc/letsencrypt/live/matchgrinder.com/` while nginx still points at those files.

## What this runbook does not do

- Merge the pull request
- Deploy application code
- Change the production server from this repository
- Rotate secrets or print certificate private keys
