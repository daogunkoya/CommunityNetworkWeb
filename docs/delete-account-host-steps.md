# Production host step for `/delete-account`

This is documentation only. Do not apply it until QA has reviewed the pull request. Do not change live nginx, DNS, certificates, or production data from this branch.

Production nginx currently serves only known client routes and returns 404 for unknown ones. After QA, install the prepared `deploy/nginx/matchgrinder.conf` from this branch (or add `delete-account` to the live known-route allowlist) and reload nginx.

Expected after that later host step:

- `GET https://matchgrinder.com/delete-account` returns the SPA shell with HTTP 200
- Unknown routes still return HTTP 404
- `/api` handling is unchanged

The page itself is public. A signed-in visitor can delete their own account with the existing `DELETE /profile` API, which revokes every session. A logged-out visitor can sign in and then delete, or request deletion through Contact or privacy@matchgrinder.com. There is no unauthenticated endpoint that deletes an account from an email address alone.
