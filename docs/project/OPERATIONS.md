# Operations
Status: APPROVED

## GitHub relay and publication
Use the existing harness contracts. The repository is public; never commit credentials, real patient data or private deployment configuration.

## Local prerequisites and setup
Owner-reported Windows tool outputs: Git 2.54.0.windows.1, Python 3.12.10, gh 2.106.1, OpenCode 2.5.1 (opencode.cmd), Node 24.15.0, npm 11.12.1 (npm.cmd), PHP 8.3.37 with php.ini and required extensions loaded, Composer 2.11.4 with successful diagnose. These are owner-reported, not independently executed readiness evidence. D-040: no local MariaDB installation; production MariaDB resides on cPanel, MariaDB-specific automated tests use isolated CI service. Do not treat production as a test database. Actual local checkout, authentication, relay, host runtime and readiness checks remain pending.

## Hosting target (D-031)
Owner confirms the existing StockFlash cPanel server as LogSalud hosting target. Do not reuse StockFlash databases, application credentials, storage, cron targets or deployment paths. Use a separate application directory outside the public web root with only Laravel public/ exposed, separate least-privilege database account and schema, restricted private clinical media, and independent environment configuration. Verify PHP web and CLI versions/extensions, MariaDB server version and InnoDB, available cron/scheduler and queue execution, domain HTTPS/document root, storage and backup limits. Do not access production systems or create databases during discovery.
Reference comparison only: StockFlash main at 1f83fe50a1f4b4b7b82998b5d9aafcd00c4d348e, composer.lock, package-lock.json and docs/harness/STACK-Y-COMPATIBILIDAD.md. Locked Laravel 13.35.0 (PHP ^8.3), Inertia PHP adapter 3.5.1, Vue 3.5.43, Inertia Vue adapter 2.3.29, TypeScript 5.9.3, Vite 7.3.7 (Node ^20.19.0 or >=22.12.0); documented MariaDB target >=10.6, not observed server version. Reuse this as a compatibility reference, not a final LogSalud version lock or proof of live server configuration. Build assets in local/CI if necessary; no Node server runtime assumed. Verify actual host and supported compatible stack before locking versions. Avoid changing shared hosting settings that could affect StockFlash.

## CI and test isolation
Use synthetic data and a fake/captured mail transport in automated tests. No real patient emails or live SMTP credentials in CI.

## Release/deployment, backups and recovery
D-032: owner rejects a remote staging environment and chooses direct deployment to logsalud.cl. Use local development and isolated CI with synthetic fixtures; no dev.logsalud.cl, staging database or duplicate remote application required. Preserve harness front-first, independent review, applicable gates, exact-SHA CI and owner acceptance/release authorization; direct-to-production is a destination choice, not permission to bypass safeguards or develop on the live server.
Before first real patient data, verify domain/TLS, private storage and media access, database isolation, backups and a recovery procedure, secrets, applicable clinical/privacy requirements, and authorized smoke checks. Before later production releases, validate migrations and rollback/recovery strategy against a separate synthetic MariaDB test database, back up affected production state, and use a controlled release window where needed. Production smoke checks must not create fictitious clinical records or send real patient mail; any controlled synthetic production check requires explicit authorization and safe isolation. Never overwrite or reset live data. Use the last known good release and a migration-aware recovery plan; no blind rollback of incompatible database changes.
Exact release commands, backup retention and restore evidence, environment compatibility, and first production release authorization remain pending. No deployment has been executed.

## Transactional email (D-011)
Pilot: a single owner-designated practice mailbox sends all transactional messages. Owner provided SMTP connection details in the discovery conversation; do not copy the password, actual mailbox identity or host into the public repository. Configure the host, port, username, rotated password, sender address and sender display name through restricted deployment configuration at setup. Owner-provided outgoing port: 465, authenticated SMTP with implicit TLS; require certificate verification. Inbound IMAP/POP3 is unnecessary for outbound transactional mail.
Use stack-native mail configuration once the stack is approved. Environment variable names and real delivery setup will be finalized then; no secret values in example configuration, prompts, issue comments or evidence. Verify the new credential via a permitted test to a controlled recipient at deployment, not during discovery. Check hosting send limits and domain authentication (SPF/DKIM/DMARC) before real use. Do not expose clinical content or authentication secrets in logs.
The credential shared in chat should be rotated before use. No live SMTP connection or mail delivery has been tested.

## Private configuration (D-061)

Retain any pre-existing local .scr untouched. Never read it in agents, import it automatically or commit it. New credential entry uses the restricted local scr.env wizard described in docs/harness/ADAPTERS.md. No new service credentials are needed in frontend. Use an isolated checkout without credentials for agents and test tools. Defer MCP to the database phase boundary. No database-dependent phase can begin until a live synthetic read-only connection and actual ownership are verified. No credentials, grants or production access are inferred from setup history.

## Deferred real-environment validations
SMTP authentication, deliverability, schedule execution and failure recovery remain pending. Confirm cPanel MariaDB version, database host as seen by the application, separate account and schema, and whether authorized remote maintenance is necessary and supported securely. No remote connection or production database creation has been performed.

## Privacy scope (D-037 revised by D-038)
Apply the revised COMPLIANCE.md requirements in normal workflow acceptance: privacy by design, versioned notice and applicable consents, verified enrollment and invitation, representative verification, general user activity log. No separate compliance release gate for D-037's removed assessments, integrations, rights or retention workflows. Keep independently approved D-031/D-032 ordinary deployment, backup/recovery and security safeguards. External legal matters remain outside V1 software scope; no claim of legal exemption.

## D-039 notification preference
Prepare the scoped marketing unsubscribe link and consent withdrawal workflow in V1; no marketing campaign delivery. Marketing templates, if introduced later, must include the link and enforce the current opt-in. Keep the 24-hour appointment reminder independent of the new configurable 3-hour cancellation/reschedule cutoff. Use fake mail in tests.

## Onboarding relay and Windows probe
Issue #1, OC comment 7607597867: local clean main 8ff06da, origin/remote exact, gh authentication and actual issue write observed; model identifiers listed and read-only hh-explorer delegation reported; 14/14 extracted reference file digests match manifest (archive itself unavailable locally, distinct original and curated ZIP digests). `harness validate` passes contracts with onboarding incomplete. `doctor` failed only the automatic OpenCode version probe; fixed Windows npm shim invocation `cmd /d /c opencode --version` (manual `cmd /c opencode --version` observed v2.5.1). Regression tests added; local post-fix verification pending. No setup publication, full baseline or host verification yet. Keep opencode_github and local_toolchain readiness pending until actual setup evidence and probe success. No need to reinstall OpenCode.

## SETUP-001 result and focused correction
Observed Issue #1 result 7608281929, main 171adcb51ac8441964f8d980ae148462b6889f53, CI 48702599333/48702599460 success. Local gates reported five PASS, but npm build omitted actual typecheck, gallery route not restricted, some required interactions/contrast incomplete. SETUP-002 targets those gaps without reinstalling dependencies or repeating initial setup. Fixed version probe recognizes `v2.5.1` as numeric version; regression tests retain nonzero exit failure and major check. Actual doctor and baseline-clean still pending. Cost USD 0.20 owner-reported; attribution not established, use available existing provider/model usage evidence only, no additional paid requests or new telemetry.

## Current baseline
SETUP-004 and CHECK-001 prove local tools, synthetic gallery and exact CI. Owner D-048 approves master kit. Final onboarding contract validation remains pending. No production host/DB/mail access verified; hosting compatibility is an explicit release blocker, and isolated CI MariaDB coverage must be approved before BACKEND. Model policy D-047, relay by OK; no additional monitoring.
