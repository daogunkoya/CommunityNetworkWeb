# Session 2026-12-09 — Production review remediation

## Session 2026-12-16 — Request-log privacy and deeper QA review

Initial status: ready. Scope: one high-risk privacy correction plus read-only app-wide review; not a redesign of authentication or blocking semantics.

Evidence: global LogRequestMiddleware logs raw query and payload, excluding only top-level passwords. Nested credentials, OAuth tokens, verification query tokens and private message text are retained in the request log.

Acceptance: WHEN any request is logged, THE APPLICATION records only method, path (without query), IP and user ID; AND passes the original request and response unchanged. No body/query/header values are logged by this middleware.

Plan: add four regression cases (nested credentials, verification query, contact, messages); demonstrate failure; replace request body logging with an allowlist of operational metadata; run targeted and broader suites; deploy only this middleware with a backup. No schema, frontend bundle or Google authentication changes. Historical log retention/credential response requires separate review; do not delete logs.

Verification: four regression cases failed before the fix, then passed with 32 assertions; PHP syntax passes. Production /api/test with synthetic query canary returns 200, and only method/path/ip/user_id appear in its log context. API d13d7e4 pushed and deployed. Rollback file: /home/ubuntu/matchgrinder-backups/20261216-privacy/LogRequestMiddleware.php. Nginx/PHP-FPM active. No frontend build changed; browser rendering/typecheck not applicable to middleware-only change.

Broader test run: 124 tests/429 assertions, seven failures (registration fixtures/validation/facilities and report-column mismatch); 112 PHP 8.5 deprecation results and five clean passes. No tests removed or suppressed. Full suite is not green. Review findings saved in QA_REVIEW_2026-12-16.md. Slice status: completed; overall app status remains partial. Next: historical logging exposure response and auth-policy consistency. Two API files and three repository documentation files changed.

Initial status: ready; prior review found unsafe disabled-provider authentication, sensitive logs, inconsistent session keys, broken tournament actions, simulated contact/notifications, missing account recovery, and UI defects.

Objective: resolve reviewed defects across existing React/Laravel architecture, verify and deploy reversible releases. User explicitly authorized multiple feature fixes and production deployment.

Plan: contain disabled-provider authentication; repair session/API contracts and recovery; repair tournaments/contact; remove misleading placeholders and fix accessibility/layout; correct TypeScript failures; add regression tests; build and deploy with backups; verify live routes and errors.

Acceptance: WHEN a disabled provider is requested, authentication fails without account mutation. WHEN an API rejects a request, UI reports failure. WHEN signup succeeds, session persistence uses the same representation as login. WHEN tournament actions are used, correct routes and lifecycle guards apply. WHEN contact delivery fails, no success is reported. WHEN navigating on mobile or by keyboard, controls remain visible and accessible.

Risks: authentication is high risk; preserve Google request contract. Production mail delivery depends on existing provider configuration. Do not send unsolicited community messages or create real registrations for testing. Existing API .DS_Store changes are user-owned.

Verification: see continuation below.

## 2026-12-10 continuation — deployed, verification partial

Implemented: disabled-provider containment; recovery and verification pages/routes; real contact transport with error reporting; canonical auth storage and session-expiry handling; query cache cleared on logout/expiry; tournament details, withdrawal and lifecycle eligibility; organizer display contract; removal of fake notifications; mobile hero/navigation and accessibility fixes; TypeScript repairs. Existing Google payload preserved. Existing organizer response fields preserved for other clients. No database migrations or mobile edits.

Tests: frontend 42/42 pass. API targeted suite 59 checks, 150 assertions, exit 0 (55 PHP 8.5 vendor deprecation reports). Typecheck and production build pass. Source ESLint: 193 errors, 19 warnings, unresolved; new recovery/contact files and remediation tests clean. Production PHP 8.4 syntax checks pass. Local isolated SQLite workflow: login, tournament register/detail/withdraw/detail, profile update, logout, token rejection pass. Browser local email login and tournament detail navigation pass; 390px dashboard screenshot confirms no CTA/card overlap; recovery route renders.

Deployment: API commit adb9c31 pushed to origin/refactor/core-systems; prior auth containment 730e37f already deployed. Frontend production bundle index-DCjAhzxM.js. EC2 backups: /home/ubuntu/matchgrinder-backups/20261210-review/api-before.tar.gz and web-before.tar.gz. Frontend assets installed before atomic index replacement; old hashed assets retained for existing sessions. PHP-FPM reloaded; nginx and PHP-FPM active. No environment credentials changed. Removed only Apple metadata sidecars introduced by the release archive.

Live verification: register/signin/recovery/contact SPA routes return 200 with new bundle; browser register offers Google and email only. Disabled Facebook/Apple requests return 422. Contact/reset/recovery validation returns 422. Existing test-account email login returns 200; authenticated profile, games, tournaments, discussions and conversations return 200; logout returns 200. Frontend URL helper resolves https://matchgrinder.com despite stale localhost frontend setting.

Behaviour comparison: PASS for targeted contracts and observed workflows, not exhaustive whole-app certification. Manifest updated. Status: PARTIAL (deployed; remaining lint, dependency and external-mail/OAuth verification documented in RISKS.md). Next task: address recorded maintenance and extend isolated browser coverage.
