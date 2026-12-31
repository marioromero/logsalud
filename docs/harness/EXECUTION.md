# OpenCode · profile 2

## Start with current authority

Resolve the permanent project root and Python launcher once. Read current status. Never promote a recovery checkout, invent a branch or discard owner work. Follow [CHECKOUT.md](CHECKOUT.md) on conflict.

- **Explicit read-only trial** directed by ARCH with ID and full dispatch SHA only. Start with `python -m harness context --trial ID DISPATCH_SHA --excerpt PATH LITERAL`. Stay on the exact checkout without sync, claim, edits or publication. Report mismatches. A plain OK or a discovered file grants no trial.
- **Onboarding** runs only approved SETUP.md work or the next missing diagnosis. **READY** checks [operations](OPERATIONS-RELAY.md) first. ARCH resumes review or the next authorized group when no operation remains. COMPLETE and RELEASED end the queue.
- **ACTIVE** runs `python -m harness recover ID` with the local active ID, even after a decision or interruption. Follow the live chain and next step. For SYNC_THEN_CLAIM, sync once and claim the successor now. For fresh work sync a clean canonical checkout, read the new state and use `python -m harness handoff --claim`. A changed packet with dirty work requires reconciliation before moving HEAD. Never use a prior ID, local checkpoint or unconfirmed reply as authority.
- **Resume** on RESUME_PENDING or RESUME_WORKTREE by inspecting the existing diff and missing step. For COMMITTED_LOCAL or PUBLISHED continue delivery of that exact candidate. A clean checkout may still be at the task base. Do not replay edits to recover a reply. A confirmed OC→ARCH reply routes ARCH. Report its sequence and comment or PR. Honor explicit pauses and questions.

## Before editing

Use the current message, directed correction and `work` once. It includes applicable file checks, new components and complete scenarios. Consult extension keys listed in `consult_packet` directly at `message.ref`. After context loss use `handoff --claim --restore-work`. For missing, clipped, conflicting or uncertain details read the full approved packet at the verified base. Check requirements wherever stated. A file hint never grants authority. Reuse only current, actually retained material.

| Risk | Within one authorized packet |
| --- | --- |
| 0 | Exact benign replacements only. Check inherited constraints, edit directly and run `literal-check ID`. No general reads, delegation, review or local suite. |
| 1 | Scoped fix with relevant code and targeted checks. |
| 2 | Apply contracts, dependencies and acceptance. Add functional tests. Flag material complexity for focused ARCH review. |
| 3 | Investigate failure modes and boundaries. Target critical controls, run full applicable CI and require ARCH verification of the exact candidate. |

Assess the highest semantic risk across the cumulative candidate. Unknown paths, authorization, isolation, privacy, money, medical instructions, integrity, migrations, concurrency, public contracts and control-plane changes are critical. Text matching is a backstop. Raise missing risk or review with ARCH before delivery. Delegate only independent questions with a concrete benefit. Keep related fixes together, preserve objective order and deliver once.

For nonliteral UI tasks follow [FRONTEND-EXECUTION.md](FRONTEND-EXECUTION.md) and referenced approved views. Implement resolved design, including constraints only in scenarios. ARCH evaluates rendering. Skip ARCH-UX.md, catalogs and routine captures. Report useful variances in RESULT. Preserve work and send BLOCK for a material conflict preventing safe implementation. For shared data use referenced contracts. For BACKEND read relevant group notes. Include new server findings from FRONTEND per [BACKEND-HANDOFF.md](BACKEND-HANDOFF.md).

Start with the relevant symbol and test. Treat start_files as hints. Batch `context --excerpt PATH SYMBOL --excerpt TEST "case name"`, then use `context --lines PATH "42-50,77"` or native reads for missing locations, omissions or clipped lines. Expand when risk or uncertainty warrants it. Bound logs at source. Avoid duplicate shell and native reads, optional probes, broad baselines and starting servers before a diagnosis requires them. Recheck Git on changes or conflicting evidence.

## Check and deliver

Reproduce the failure first where practical. Inspect the scoped diff and prove the affected behavior with the smallest suitable check. Verify relevant shared callers, boundary states and a preserved sibling. Fix a related defect on the same candidate before RESULT only within approved cause and paths. Report other findings to ARCH. After a failure inspect bounded evidence and rerun the relevant check after inputs change. Preserve every required gate. Reuse only under the established equivalence rules.

For an approved local-only task stop at EDITED_ONLY. Otherwise run `git diff --check` and `python -m harness deliver ID` once for the batch. This checks cumulative content, publishes only the topic, opens or resumes its PR, waits boundedly and posts HH1 after qualification. Optional `bundle BASE` shows committed changes and omissions. ARCH verifies exact code, scope and CI. No local verify or bind-review is needed in profile 2. Never merge, deploy or infer human acceptance.

Supply sanitized findings via `--body-file -` or an ignored file. Include the backend case and effect per [QUALITY.md](QUALITY.md). A pending delivery can reuse the summary only in the same checkout for that task comment, base and head. Otherwise refresh it. On CI_PENDING name the PR, run or missing event, responsible actor and condition for resumption. Continue deliver on that candidate after the event. Recheck runs. For an in-scope product failure use the validated topic at the exact head with matching claim. Never recreate closed or merged PRs. Changed authority requires reconciliation and requalification.

## Failures and recovery

Stop product attempts at three unresolved technical keys or nine total per group and epoch. Preserve every key. An unexplained green rerun resolves nothing. Record original failure, cause, correction or confirmed infrastructure diagnosis and relevant successful evidence in RESULT or BLOCK. Only ARCH can commit a resolution under [HANDOFF.md](HANDOFF.md). Missing proof, quota and verified resource incidents are distinct from product failures.

On exhaustion deliver posts BLOCK even when dirty. Recovery and claim retry that relay before work. For local gate or QA exhaustion immediately use `post ID --kind BLOCK --body-file PATH` with compact ignored evidence. Only POSTED, ALREADY_POSTED, BLOCK_POSTED or BLOCK_ALREADY_POSTED confirm transfer. If sending fails, preserve changes and report the actual error. On the next OK reconcile the live issue and retry only the missing relay without product edits, gates or budget resets.

## LogSalud profile

D-062 applies to all new work. Follow the active model policy in .harness/project.json and the approved session selection. Never infer a paid budget or switch based on a tool error. Optional tools include plan-focus for the project matrix, review-brief for a working diff and native audit for an explicitly requested measurement (AUDIT.md). OpenCode publishes topic PRs. D-063 authorizes ARCH to integrate. ARCH integrates CI-verified product candidates within the owner authorization recorded in the project profile. An isolated trial cannot close a group.

## LogSalud D-070 canonical checkout
D-070 LogSalud branch lifecycle: ARCH (GPT) owns remote inventory, exact-SHA ancestry/diff review, closure of superseded PRs and safe retirement decisions after each verified integration and before new dispatch. main is the single canonical product branch; at most one active product hh/ topic; explicitly tracked maintenance exceptions (currently PR #16) allowed. Keep exact packet/receipt evidence and open visual issue separate from branch lifetime. Delete fully integrated tips only after exact live ref/ancestry and CI checks; archive unique/superseded/experimental commits by immutable verified remote tag archivo/YYYY-MM-DD/<branch> before deleting refs. Do not bulk-merge historical branches, delete unverified new work, force-push, remove local worktrees or touch unrelated processes. ARCH performs available GitHub actions; if connector lacks ref deletion/tag mutation, batch exact reviewed cleanup via owner-authorized local Git with expected SHA/lease and verified archive, never claim execution until observed. OC does not decide retention/merge/delete. On OK follow the state and recovery order above. In ACTIVE recover the local packet before sync. Sync a clean canonical checkout once for fresh work or SYNC_THEN_CLAIM. Preserve local edits and resume only the verified same task. Reconcile any divergent or unexpected checkout before switching tasks. Never fall back to trial. A plain OK cannot activate old trial. Once a topic is merged or archived, return to canonical main. Record outstanding cleanup explicitly; do not create new branches merely to archive. No generator-wide change or new destructive capability.

LogSalud D-092 supersedes D-076/D-083 development location and hosted build procedure. Use only the owner-registered non-served PC development clone, with its verified Python launcher and harness.devRoot. Preserve the retired cPanel development checkout and evidence; no OpenCode, compilation, dependency installation, browser or new product work on cPanel. GitHub remains canonical. After each exact reviewed FRONTEND integration and full post-merge CI, the approved GitHub Actions FTPS adapter publishes only compiled assets to the verified synthetic preview; deployment is disabled until one-time target/grant/baseline checks. Follow docs/project/OPERATIONS.md and docs/project/FTPS-PREVIEW.md. Fail closed on runtime or target drift. No unmerged topic, production, private data, secrets or DB deployment; maintain staged acceptance.

D-092 is the current project-specific checkout and preview authority; D-076/D-083 and their old commands are historical only. Do not run cPanel tools to continue an old task.

Serialize heavy work on constrained hosts. Avoid duplicate servers and optional builds. Use authorized remote CI where applicable. EAGAIN and pthread_create require infrastructure diagnosis. Eligible reads retry after 1 and 3 seconds. Check remote effects, live task and local recovery before retrying any uncertain POST, commit, push or workflow. Never kill unrelated processes. If the shell fails, use an independent terminal at the same root and recover the active ID. If still blocked and the relay works send one directed BLOCK with sanitized cause, preserved work and required action.

LogSalud D-097: do not invoke delivery/publish/PR CI on intermediate edits. Continue within the approved batch until the complete feature/correction candidate is reviewable, then deliver once through the standard exact full remote checks. A skipped intermediate/WIP commit is not deliverable and cannot be integrated or credited. Isolated harness maintenance follows the separate D-097 administrative review/local checks policy; no GitHub tests for that work.
