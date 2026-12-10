# Operations
Status: DRAFT

## GitHub relay and publication
Use the existing harness contracts. The repository is public; never commit credentials, real patient data or private deployment configuration.

## Local prerequisites and setup
Actual local versions and readiness evidence remain pending.

## CI and test isolation
Use synthetic data and a fake/captured mail transport in automated tests. No real patient emails or live SMTP credentials in CI.

## Release/deployment, backups and recovery
Deployment and recovery requirements remain to be specified.

## Transactional email (D-011)
Pilot: a single owner-designated practice mailbox sends all transactional messages. Owner provided SMTP connection details in the discovery conversation; do not copy the password, actual mailbox identity or host into the public repository. Configure the host, port, username, rotated password, sender address and sender display name through restricted deployment configuration at setup. Owner-provided outgoing port: 465, authenticated SMTP with implicit TLS; require certificate verification. Inbound IMAP/POP3 is unnecessary for outbound transactional mail.
Use stack-native mail configuration once the stack is approved. Environment variable names and real delivery setup will be finalized then; no secret values in example configuration, prompts, issue comments or evidence. Verify the new credential via a permitted test to a controlled recipient at deployment, not during discovery. Check hosting send limits and domain authentication (SPF/DKIM/DMARC) before real use. Do not expose clinical content or authentication secrets in logs.
The credential shared in chat should be rotated before use. No live SMTP connection or mail delivery has been tested.

## Deferred real-environment validations
SMTP authentication, deliverability, schedule execution and failure recovery remain pending.
