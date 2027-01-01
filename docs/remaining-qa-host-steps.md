# Production host steps for remaining live-audit P2 items

These steps are documentation only. Do not apply them until QA has reviewed the pull request. Do not change live nginx, DNS, certificates, or production data from this branch.

After QA, install the prepared `deploy/nginx/matchgrinder.conf` and reload nginx.

Expected after that later host step:

- Successful hashed `/assets/` responses send `Cache-Control: public, max-age=31536000, immutable`
- Missing `/assets/` files return 404 with `Cache-Control: no-store`
- `index.html` and client routes send `Cache-Control: no-cache`
- HTTPS listens with HTTP/2 (`listen 443 ssl http2`)
- `Server` no longer includes the nginx version (`server_tokens off`)
- `/.well-known/security.txt` is served from the web build
- Unknown routes still return HTTP 404
- Google Identity Services and the Lindy widget remain allowed by the existing CSP

The security-header snippet is included again in the cache locations so Cache-Control does not drop HSTS, CSP, or the other prepared headers.
