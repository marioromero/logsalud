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
- Patient: RUT, email, phone, observations.
- Appointment: patient, professional, selected service and scheduled time.
- Attendance: patient, date, description, observations, photographs and possible treatment-plan membership.
- Treatment plan: patient, common treatment goal, grouped attendances, total/completed/remaining counts.
- Patient access link: privately shared per patient for history access; authentication and lifecycle unresolved.

## Lifecycle, rules, invariants and calculations
Patients may book their first visit or be booked by a professional. A professional alone creates plans and may group or leave attendances ungrouped. The system displays total, completed and remaining plan counts; exact counting rules and status transitions remain to be defined. Distinction between booked appointments and recorded attendances is conceptual, not yet a finalized schema.

## Validation, errors and concurrency
Open: RUT normalization and uniqueness, slot overlap and concurrent bookings, durations, appointment states, plan membership/movement constraints, media validation and failure handling.

## Privacy, retention and audit
Open: authorization boundaries, patient verification and link revocation, photograph consent and access, record retention and audit requirements. No real patient information in public repository or synthetic test fixtures.

## Mock fixtures and real data boundary
Synthetic examples only until approved integration and authorized real-data access. No product implementation before harness readiness.
