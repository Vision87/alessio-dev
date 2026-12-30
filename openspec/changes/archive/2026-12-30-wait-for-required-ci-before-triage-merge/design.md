# Design

## Context

See `proposal.md` for the observed failure. Triage serializes processing,
rebases and optionally normalizes the lockfile, validates the resulting head
on a read-only runner, and attempts a SHA-matched merge. The separate CI and
Preview workflows publish required checks asynchronously. In PR #29, triage
published a lockfile commit; the CI run for the new head ended
`action_required` without jobs, and the merge was rejected by branch policy.

## Goals / Non-Goals

**Goals:**

- Distinguish incomplete or unavailable checks from actual validation failure.
- Preserve head/base stability, label opt-out, branch protection, and credential
  isolation across retries.
- Allow other candidates to make progress while one waits.

**Non-Goals:**

- Bypass required checks, automatically approve protected workflows, or expand
  the class of pull requests eligible for auto-merge.
- Replace Vercel Preview validation or merge arbitrary human-authored updates.

## Decisions

### Gate on authoritative required checks

After the existing candidate validation, inspect the applicable branch
protection and ruleset requirements and GitHub's PR check/mergeability data.
Match required contexts and their configured source apps to results for the
current head or GitHub's current synthetic merge commit, according to GitHub's
required-check semantics. Treat missing, pending, approval-blocked, ambiguous,
or unreadable data as waiting; only accepted successful results permit a merge
attempt. Surface a failed required check through the existing failure path.
Inspect all applicable rules, including their source restrictions; if the
workflow cannot establish them, fail closed with an actionable diagnostic.

Re-check eligibility, labels, head, base, and required status immediately before
the existing SHA-matched merge. GitHub branch protection remains the final
authority if state changes during the API race. Distinguish a newly pending
policy rejection from a terminal merge failure. Do not use `--admin` or rely
on GitHub auto-merge, which could merge later without the workflow's last
eligibility and base checks.

### Resume instead of holding a runner

Persist waiting state through the existing label and current GitHub check
state, rather than holding the serialized runner open for Preview deployment.
Resume targeted candidates on relevant check/status or workflow completion
events, plus a bounded scheduled recovery sweep for missed events and manual
reruns. Filter events to the repository, current candidate SHA, and eligible
Dependabot PR; avoid processing unrelated checks or triggering on triage's own
completion. Because GitHub Actions concurrency can replace pending runs, the
recovery sweep must fairly revisit all eligible waiting candidates and not
repeatedly select only the oldest blocked PR. A resumed run repeats the
existing exact-head validation if there is no trustworthy proof for that
head/base pair.

Avoid tight dispatch loops: a waiting result must not immediately dispatch
itself again without a new external check state or the scheduled recovery
interval. Keep `auto-merge` while waiting and deduplicate blocker comments by
candidate head and blocker state. Report approval-required runs with their URL
and operator action, without changing repository-wide approval settings.

### Preserve trustworthy candidate provenance

Use the same npm version as standard CI for lockfile normalization and
validation to reduce avoidable head churn. When triage must publish a new
head, confirm that required CI actually runs for that head. If GitHub requires
approval or suppresses the event, leave the candidate waiting and surface the
recovery path; do not silently reuse old checks or approve untrusted execution.
Do not weaken the existing author/file/opt-out classification to accommodate
unverified commits. The narrow exception for verified triage-generated
lockfile-only commits applies both to classification and to retries of an
already-labelled candidate.

The provenance-producing workflow run contains only trusted jobs and does not
execute pull-request code. The trusted triage job verifies the source
candidate's eligibility before normalization and, after publishing the resulting
head, records the repository, PR, source head, base, normalization commit, and
its parent in a GitHub Actions artifact attached to that run. Candidate
installation, lint, test, and build run separately with read-only credentials,
and their results are bound to the exact candidate and base.

A later verifier obtains the artifact and run metadata from GitHub, verifies
that they belong to the expected repository and trusted-only workflow revision
from the protected default branch, and binds the evidence to the exact PR and
candidate. A run that executes pull-request code cannot produce trusted
provenance, even if its other jobs are trusted: artifact metadata alone does
not identify the producing job. The verifier independently checks the
recorded commit and parent, that the commit changes only the permitted
lockfile, and that the trusted run established the source candidate's
eligibility. Author names, commit messages, and PR-controlled text are not
proof.

Re-establish eligibility and provenance after any candidate change and before
merging. Missing, expired, inaccessible, forged, or mismatched evidence cannot
authorize the exception; fail closed and report how to recover rather than
assuming the commit is trusted. Verify this mechanism against GitHub's actual
workflow and artifact metadata and retention behavior before relying on it.

## Risks / Trade-offs

- **Missing event or delayed CI** -> Scheduled recovery and explicit waiting
  diagnostics provide a safe fallback, at the cost of delayed merging.
- **Repeated checks or queue starvation** -> Bound and deduplicate retries,
  filter irrelevant events, and fairly visit eligible candidates.
- **Forged check or stale head** -> Honor check source identity and re-check
  the candidate and base immediately before the SHA-matched merge.
- **Workflow approval cannot be automated safely** -> Keep the PR labelled,
  report the approval URL, and resume after an operator acts.
- **Policy discovery fails or differs across rulesets** -> Fail closed and
  report the missing information instead of guessing that checks passed.

## Migration Plan

Deploy workflow changes through a normal reviewed PR. Validate the waiting,
retry, and success paths with controlled test cases before re-enabling a
previously blocked Dependabot candidate. Roll back the workflow change if
necessary; branch protection remains in force throughout.
