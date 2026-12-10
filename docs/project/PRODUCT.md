# Product specification
Status: DRAFT — owner discovery, not an approved specification baseline

## Goals and users
LogSalud is a web SaaS connecting health professionals (including kinesiologists and massage therapists) with patients through online appointments, an attendance history, and treatment plans.
The first pilot is operated by a single professional in one consultation/practice. The professional signs in at logsalud.cl with username and password and enters the management intranet directly.
Roles: Administrator, Professional, Patient. An Administrator may also be a Professional.

## Scope and exclusions
MVP: practice settings (name, logo, address, phone, email, description), team and service management, professional availability, online booking, patient records, attendance notes and photographs, treatment plans, patient-facing history and private access links.
Initial operation: one pilot practice; multi-practice operation is a later scaling goal.
Phase 2, explicitly outside MVP: central public LogSalud website/portal for professionals and patients, online payments, and scaled multi-practice operation. No product stack, provider or deployment commitment is approved yet.

## Workflows and acceptance
- Administrator configures the practice, creates professionals, defines services with approximate durations and assigns services to professionals. Owner describes full read/edit access within the practice; clinical access boundaries require clarification before baseline approval.
- Professional creates and edits availability, views the daily agenda, creates patient records, books appointments for patients and reviews their attendance history. The patient record includes the owner-specified clinical and identification fields (D-004), detailed in DOMAIN.md. Clinical fields are completed by the professional, not in public booking.
- A new or existing patient may self-book by selecting a professional, an available time and a treatment/service. Valid patient self-bookings are confirmed automatically, without professional approval (D-002). Availability must be rechecked at confirmation; concurrent requests must not double-book the professional. If unavailable, show a clear message and allow another slot selection. Professionals can share a booking link; /agenda is a suggested route, not a final routing contract.
- Patients may cancel or reschedule their own future appointments through a private appointment-management link, subject to a practice-configurable advance notice cutoff (D-003). A 24-hour initial setting is proposed, not fixed. After the cutoff, contact the professional. A reschedule confirms the new available slot and releases the old slot atomically; if unsuccessful, preserve the original booking. Appointment link access is scoped to the booking, never to clinical history or profile changes; secure delivery and verification are specified before implementation.
- Public booking collects only data needed for the appointment (D-004). Required booking contact/identity fields: full name, RUT, email and telephone. Telephone is mandatory so the professional can contact the patient (D-005). Service, professional, date and time are booking selections. Do not request address, diagnostic or other clinical information. Do not expose or overwrite existing patient information on the basis of a submitted RUT or unverified booking contact. Resolve identity and contact changes through the professional's verified workflow.
- Professional records each completed attendance with description, photographs and observations.
- Professional alone creates a treatment plan, normally after the consultation. A plan groups attendances with a common goal. A patient may have multiple active plans concurrently (D-006); each plan has its own objective, attendance grouping and progress. The UI supports dragging attendance cards into plans or leaving them ungrouped and shows total, completed and remaining attendances (example: 10, 4, 6).
- Patients see their own attendance observations, dates, progress photos, plan grouping when applicable, and the next appointment visually distinguished by a different color. Patients cannot create plans.
- Private history access (D-001): the professional generates a revocable, opaque, unpredictable patient-specific link and shares it through a channel of choice. The patient enters a short-lived, single-use six-digit code delivered to the previously verified email address. No patient password or account registration is required. RUT fragments are not authentication credentials. Public booking does not require portal authentication and cannot disclose existing patient records.

## Nonfunctional and compliance requirements
Health information, patient photographs and identifiers require confidential handling, verified authorization and a defined privacy policy. Public repository documentation must not contain real patient records, photographs, secrets or production credentials. Use synthetic fixtures for development and testing. Applicable safeguards must be assessed before real data use. For clinical records, Law 20.584 arts. 12–13 and Decree 41 apply; Law 19.628 arts. 7, 10–11 applies now. Law 21.719 amendments take effect 2027-10-15 under Law 21.855 (published 2026-11-23). Design for its arts. 14 quater and 14 quinquies from the outset. The chosen authentication method is a risk-based project decision, not a statutory safe harbor or full compliance certification. Clinical record retention, legitimate access (including limits on unrelated administrative staff), patient access/copies, consent, backups, audit and applicable technical regulations require detailed review before real data use.

## Open decisions
- Detailed email verification, contact-change/recovery and representative/minor access workflows; email provider and costs remain unapproved.
- Appointment lifecycle details (no-show, exceptions, exact cutoff and link verification), availability and duration rules.
- Patient identity, professional visibility of patient records, clinical access by administrators, plan lifecycle and membership rules.
- Whether to establish a minimal practice data boundary from day one while keeping the MVP single-practice.
- Deployment, stack, storage, notification and costs; detailed acceptance criteria and design to be defined during onboarding.
