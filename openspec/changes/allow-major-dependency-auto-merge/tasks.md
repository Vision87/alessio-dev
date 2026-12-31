# Tasks

## 1. Classification reliability and policy

- [x] 1.1 Replace blocked `pull_request_target` classification and retry triggers with trusted CI-completion and recovery triggers; verify event filtering, workflow-chain limits and fallback behavior without changing GitHub's event security policy.
- [x] 1.2 Extend the shared classification policy to accept verified major npm updates without changing existing authorship, file-scope, provenance, draft, base or opt-out rules; verify focused tests cover major, minor, unknown metadata and ineligible candidates.

## 2. Existing candidate reclassification

- [x] 2.1 Verify an authenticated source of update-type metadata for an existing PR and exact head in the chosen reclassification event context; test missing, stale and unsupported metadata fail closed.
- [x] 2.2 Implement bounded, paginated, idempotent post-deployment reclassification of open Dependabot PRs through the shared policy; verify existing eligible majors are visited and one blocked candidate does not prevent others being considered.
- [x] 2.3 Preserve prior failure and operator opt-out decisions using verifiable label history or durable evidence; test removed labels, ambiguous history, repeated runs, stale heads and concurrent opt-outs do not cause unsafe relabelling.
- [x] 2.4 Bind any new classification evidence to a trusted-only workflow revision, source eligibility, PR and exact head; test valid, forged, expired, mismatched and untrusted evidence and confirm candidate code retains read-only credentials.

## 3. Validation and operations

- [x] 3.1 Test that major candidates wait for missing or pending required Preview checks, fail through the existing report path on failed checks, and proceed only for current successful checks and unchanged eligibility.
- [x] 3.2 Document the major-update policy, post-deployment reclassification, recovery, opt-out and residual test-coverage risk; verify the instructions identify how to stop or recover a candidate.
- [ ] 3.3 Exercise a controlled end-to-end reclassification and guarded-merge dry run covering an existing eligible major and an ineligible or failed candidate; verify GitHub starts the trusted replacement workflow, branch protection, exact-head checks and credential isolation remain in force. If deployment is required, leave this task incomplete until the live result is observed.
- [x] 3.4 Run focused tests, repository lint, Jest, build, OpenSpec validation and relevant GitHub Actions workflow validation; record results and any blocker.

  Validation: focused triage tests and all 107 Jest tests passed; lint passed
  with existing warnings; production build, strict OpenSpec validation, and
  actionlint passed. The live GitHub check requires deployment.
