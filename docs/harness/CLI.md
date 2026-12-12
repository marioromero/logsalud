# Local CLI — selective reference

Use the Python invocation recorded in profile.python_command (examples use python). From project root:

- python -m harness init --name "Project" --repo owner/project --branch main --ui web --database yes --opencode-major 2
- python -m harness status; doctor; ready; validate
- python -m harness context --actor ARCH (or OC) [--since SHA --retained PATH (repeatable)]
- python -m harness context --requirement R-001 (also --group, --decision, --component)
- python -m harness design-prompt
- python -m harness setup check|run|verify|publish (onboarding only)
- python -m harness baseline-clean; sync [--carry]
- python -m harness handoff --actor ARCH --emit ID (generate header)
- python -m harness handoff --actor OC --claim
- python -m harness preflight ID; plan ID [--gate G-ID]
- python -m harness verify ID; proof ID
- python -m harness bind-review ID --response .harness/.run/ID/reviewer-response.json
- python -m harness recover ID
- python -m harness prune ID (optional; accepted inactive group, only local duplicates of exact committed successful evidence)
- python -m harness deliver ID --body-file .harness/.run/ID/result.md [--timeout 600]
- python -m harness ci-check SHA [--branch BRANCH --event push|pull_request]
- python -m harness ci-wait SHA [--branch BRANCH --event push|pull_request --timeout 600]
- python -m harness post ID --kind BLOCK --body-file .harness/.run/ID/block.md
- python -m harness ci; core-impact; product-mode; impact (CI usage)
- publish ID; prepare-publication ID; stage-publication ID; publish-check ID (diagnostic publication primitives; normal orchestrator uses deliver)

Semicolon-separated examples are separate commands. init creates DRAFT without overwrite. doctor observes local tools; readiness validates structure, not human truth. context/plan read-only; preflight validates scope before coding. verify uses configured reuse automatically, prints failure tail and diagnostic path; bind-review binds actual delegated response. recover is read-only and reports next_step for existing proof/review. prune is explicit, never automatic; preserves pending work and failed diagnostics. deliver performs exact reviewed publication, CI and reply once; no AI publisher. Exit 2 means pending, not failure. ci-check/ci-wait --allow-control is for structural dispatch evidence only, never product acceptance. See EXECUTION.md for normal flow, SETUP.md for onboarding, HANDOFF.md for transitions. No auto deploy.

D-053: plan-focus ID [--actual] (read-only deterministic routing; --actual includes candidate identity), plan-focus --path PATH [--path PATH] (architect simulation only), bind-pre-review ID --response PATH (actual independent response, before verify for opted-in packets; ordinary verify then binds it automatically). FULL fallback means no selective claim, never fewer final gates.

D-055 deep audit (local, default OFF): audit on|off|status; audit collect ID [--session ses_ID] [--publish]. See AUDIT.md for retrospective/automatic capture, native source limits and privacy. No audit command runs product tests.

`python -m harness review-brief ID`: opted-in D-058 review-first workflow; builds ignored local exact-candidate review-brief.json with scoped textual diffs (including new files), criteria, compact actual focus and explicit omitted-file markers. Read-only on product tree; candidate mutation blocks. Independent review and binder/full gates remain mandatory. Do not publish the raw brief or read sensitive files.
