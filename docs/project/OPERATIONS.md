# Operations
Status: DRAFT

## GitHub relay and publication
Use the existing harness contracts. The repository is public; never commit credentials, real patient data or private deployment configuration.

## Local prerequisites and setup
Actual local versions and readiness evidence remain pending.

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

## Centralized connection configuration (D-013)
Owner requests a single .scr file accessible to OpenCode for FTP/SFTP, email, database and other connections to avoid repeated credential requests.
The committed .scr.example is a value-free configuration contract. Create .scr in the local repository root only, with real values supplied through a trusted local setup or a restricted secret store. The root .scr is ignored by Git. It is a data file, not an executable script; no shell sourcing or evaluation. Never publish it, copy it into build artifacts or web roots, include it in prompts or evidence, or force-add it. Use restricted filesystem permissions and keep production credentials separate from local/test credentials; rotate the previously shared email password before use.
OpenCode must locate .scr only when a specifically authorized connection or setup task needs it, report missing keys by name only, and map the necessary values to the approved stack's native environment configuration without displaying secrets. Prefer SFTP/FTPS over unencrypted FTP; do not connect to production databases, send real emails, deploy, or transfer files without the applicable owner authorization. Availability of credentials is not authorization to use them. No additional vault service or dependency is required for the MVP. CI remains synthetic unless a separately authorized deployment uses protected environment secrets.
At setup, verify git check-ignore for .scr, ensure it is untracked, validate required keys without printing values, and confirm the file is outside public document roots. Local file population and actual connection checks are pending; the GitHub connector does not have access to the owner's local checkout.

## Deferred real-environment validations
SMTP authentication, deliverability, schedule execution and failure recovery remain pending.

## Privacy scope (D-037 revised by D-038)
Apply the revised COMPLIANCE.md requirements in normal workflow acceptance: privacy by design, versioned notice and applicable consents, verified enrollment and invitation, representative verification, general user activity log. No separate compliance release gate for D-037's removed assessments, integrations, rights or retention workflows. Keep independently approved D-031/D-032 ordinary deployment, backup/recovery and security safeguards. External legal matters remain outside V1 software scope; no claim of legal exemption.

## D-039 notification preference
Prepare the scoped marketing unsubscribe link and consent withdrawal workflow in V1; no marketing campaign delivery. Marketing templates, if introduced later, must include the link and enforce the current opt-in. Keep the 24-hour appointment reminder independent of the new configurable 3-hour cancellation/reschedule cutoff. Use fake mail in tests.
