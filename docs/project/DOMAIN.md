# Domain and data contracts
Status: DRAFT — owner discovery, not an approved data contract

## Roles and permissions
- Administrator: manages their practice, team, services and service assignments; owner describes full read/edit access to that practice. Clinical record access boundaries remain open.
- Professional: manages own availability and agenda, creates patient records, books appointments, records attendances and creates/organizes treatment plans.
- Patient: self-books or is booked by a professional; reads own attendance history and progress; cannot create treatment plans.

## Entities, fields and relationships
Conceptual entities derived from owner description (not a physical database schema):
- Practice: name, logo, address, phone, email, description.
- Professional: practice/team membership and assigned services; may also administer the practice.
- Service: practice service with approximate duration and professional assignment.
- Availability: professional's available schedule.
- Patient identification/contact fields (D-004): Nombre (full name), RUT, Domicilio (address), Fecha de ingreso (admission date), Correo (email), Teléfono (phone). Retain previously requested patient observations. Proposed default: admission date is prefilled at first clinical intake, editable by authorized professional; not inferred from an online reservation.
- Clinical record/evaluation fields (D-004): Diagnóstico, Evaluación, Antropometría, Exploración física, Pruebas especiales, Exámenes/ imágenes, Sintomatología, Objetivo de la terapia. Preserve all owner-specified fields; professional completes them during care, including later updates when appropriate. Field types, requiredness, longitudinal evaluation model, units and attachment formats remain to be defined; do not force every clinical field at first booking.
- Public booking data: name, RUT, email and phone (all required; D-005 clarifies D-004); selected professional, service and slot. No clinical data or address collected in public booking. A provisional booking identity does not authorize clinical history access or overwrite verified patient contact or clinical records.
- Appointment: patient or provisional booking identity, professional, selected service, scheduled time, status; private scoped management link and configurable cutoff (D-003).
- Attendance: patient, date, description, observations, photographs and possible treatment-plan membership.
- Treatment plan: patient, common treatment goal, grouped attendances, total/completed/remaining counts. A patient may have multiple simultaneous active plans, each with independent progress (D-006).
- Patient access link: privately shared per patient for history access; authentication requires a single-use, short-lived six-digit email code sent only to a previously verified address; revocable opaque link, no RUT-based authentication (D-001).

## Lifecycle, rules, invariants and calculations
Patients may book their first visit or be booked by a professional. Public self-bookings are automatically confirmed when valid and available (D-002), with no manual approval state required. Confirmation must atomically enforce non-overlap for the professional; a conflicting request cannot create a confirmed appointment. Patient self-cancellation or rescheduling is permitted before the configured cutoff (D-003); release cancelled slots, preserve appointment history, and atomically switch slots on successful reschedule. Do not cancel the original booking when the replacement fails. Professional contact is required for patient changes after cutoff. A professional alone creates plans and may group or leave attendances ungrouped. Multiple concurrent active plans per patient are permitted; progress is calculated per plan. Membership cardinality and movement rules remain open. The system displays total, completed and remaining plan counts; exact counting rules and status transitions remain to be defined. Distinction between booked appointments and recorded attendances is conceptual, not yet a finalized schema.

## Validation, errors and concurrency
Open: RUT normalization and uniqueness, detailed slot/duration rules and concurrency implementation, exact cutoff behavior and no-show states, plan membership/movement constraints, media validation and failure handling.

## Privacy, retention and audit
D-001: enforce patient/practice authorization on every history and private media request; no public clinical photo URLs; expire and invalidate used codes, limit attempts and resend requests, use HTTPS, protect stored tokens/codes, revoke access on link revocation or verified contact change, and log security events without secrets or clinical content. Email address verification must establish the patient's identity through the professional's workflow, not solely an unverified booking submission. No independent MFA claim if link and code are delivered through the same email account. Exact thresholds and recovery workflow will be specified before implementation. Open: clinical staff access boundaries, photograph consent, record retention and audit requirements. Clinical and contact information must remain private; public booking and appointment-management access do not grant access to clinical history. Protect sensitive fields and attachments; preserve attributable clinical changes instead of silently overwriting prior clinical record entries. No real patient information in public repository or synthetic test fixtures.

## Mock fixtures and real data boundary
Synthetic examples only until approved integration and authorized real-data access. No product implementation before harness readiness.
