# Remaining verification and maintenance

- Google request payload is preserved and covered by regression tests. User confirmed real production Google sign-in; this session did not complete a personal Google OAuth flow.
- Contact transport success/failure, recovery tokens and email verification are tested in isolation. Actual production mailbox delivery needs inbox confirmation. Production uses the existing Mailtrap transport; credentials were not changed.
- Source lint reports 193 errors and 19 warnings across 126 files, largely legacy typing/hooks issues. New recovery/contact code and remediation tests have no lint findings. This release is not a claim of full application cleanup.
- Dependency audit reports unresolved advisories. Dependency major upgrades and bundle splitting need dedicated regression-tested maintenance.
- Browser coverage is targeted, not exhaustive: community-message sending, payments, administrative mutations, and every CRUD combination were not exercised on production.
- Production test account has weak fixture credentials. Remove or restrict demo/test access in a separately authorized account-security cleanup; no existing account was deleted or modified here.
