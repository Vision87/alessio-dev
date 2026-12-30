# Tasks

## 1. Required-check gate

- [x] 1.1 Implement required policy and check discovery for the current PR head or GitHub merge commit, including configured app identities, and verify pending, missing, stale, untrusted, and inaccessible results fail closed.
- [x] 1.2 Gate the existing SHA-matched merge on successful required checks and a fresh eligibility, head, and base recheck; verify genuine failures use the existing report path while pending policy races remain waiting.

## 2. Retry and candidate handling

- [x] 2.1 Add filtered check/status-driven retries and a bounded recovery sweep, and verify a waiting PR is revisited without self-trigger loops or starving another eligible candidate.
- [x] 2.2 Preserve `auto-merge` and report deduplicated actionable diagnostics for missing or approval-blocked CI, and verify an approved or rerun check resumes evaluation.
- [x] 2.3 Align triage's npm version with CI and implement run-bound artifact provenance in a trusted-only workflow run, with candidate validation isolated in a separate read-only run and bound to the exact candidate and base; verify the trusted workflow, source eligibility, exact candidate, parent, and lockfile-only diff, re-establish provenance on retries, fail closed with recovery guidance when evidence is unavailable, and verify fresh-head checks and opt-out safeguards.

## 3. Validation and operations

- [x] 3.1 Add focused automated tests for required-check status and source mapping, approval blockers, failures, retries, fairness, stale head/base, opt-out, transient API failures, and valid, forged, expired, mismatched, changed-candidate, or untrusted-run provenance; verify the tests pass.
- [x] 3.2 Document the waiting, approval, retry, and recovery behavior, and verify the guidance identifies the relevant PR checks and workflow runs.
- [x] 3.3 Exercise a controlled preview-to-merge dry run covering pending checks followed by success and a failed required check, and verify branch protection and credential isolation remain in force.
- [x] 3.4 Run repository lint, Jest, build, and relevant workflow validation, and verify the results for the proposed change.
