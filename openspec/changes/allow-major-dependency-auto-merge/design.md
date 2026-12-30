# Design

## Context

See `proposal.md` for the motivation. The label workflow currently accepts
patch and minor updates and major GitHub Actions updates, but rejects major
npm updates. It uses Dependabot metadata and a trusted classification artifact;
the merge flow rechecks eligibility and requires current CI and Preview checks.
The retry router selects only PRs already carrying `auto-merge`, so it cannot
discover the unlabelled existing candidates by itself.

The label and retry workflows use `pull_request_target`. GitHub's default
event policy blocks this event for public repositories; the annotation on
the latest classification run for #30 confirms that this prevented startup.

## Goals / Non-Goals

**Goals:**

- Reuse one classification policy for new and existing candidates.
- Preserve trusted provenance and the separation between privileged workflows
  and candidate-code execution.
- Make the deployment-time reclassification bounded, recoverable and safe
  against repeated relabelling of previously failed candidates.

**Non-Goals:**

- Bypass branch protection, approve a blocked workflow, or guarantee that
  passing tests catch every breaking dependency change.
- Change GitHub's event security policy to allow `pull_request_target`.
- Group major updates or change existing rules for unsupported PR authors or
  paths.

## Decisions

### Extend the existing classification policy

Accept known semver-major npm metadata alongside patch and minor updates,
without relaxing any other eligibility checks. Unknown or unavailable metadata
remains ineligible until it can be verified. Keep major updates individually
reviewable. Changing branch protection or directly labelling every Dependabot
PR would bypass the existing policy and is rejected.

### Reclassify open candidates using trusted evidence

Replace blocked triggers with a trusted default-branch classification workflow
triggered by completion of the repository's CI workflow, plus bounded
scheduled and manual recovery for missed events and already-open PRs.
Independently resolve and verify the current PR and head; do not execute PR
code, trust upstream artifacts, or let an untrusted workflow select privileged
actions. Verify GitHub's event behavior and workflow-chain depth before relying
on this path, including fallback when CI never completes or a run is cancelled.
Keep the retry router responsive without `pull_request_target`, and preserve
the existing check/status-driven and scheduled recovery behavior.

On deployment to the default branch, run a bounded, paginated, idempotent
reclassification of existing open Dependabot PRs, including unlabelled ones.
It must use current PR metadata, supported files, authorship, opt-out and
provenance checks, not just label names. Use the same classification decision
for event-driven and reclassification paths. Establish update-type metadata
from an authenticated, verified source for the exact current candidate; do not
assume an event payload or `dependabot/fetch-metadata` supports a dispatch or
push context. Verify the chosen mechanism during implementation and fail
closed with actionable recovery if metadata cannot be established.

Classification evidence for the current head must remain verifiable by the
merge workflow. If a new trusted-only workflow or event type produces evidence,
update the verifier and its tests to authenticate its workflow identity,
revision, source eligibility, PR and exact head. Do not treat arbitrary
dispatch inputs, PR-controlled text, or artifact names as proof. Candidate
installation, tests and build remain isolated with read-only credentials.

Distinguish a previously unclassified candidate from one whose `auto-merge`
label was removed after a failure or by an operator. Use reliable, paginated
history or durable evidence and fail closed if that distinction is unclear.
Do not let later scheduled recovery or another deployment silently relabel
failed or deliberately opted-out candidates. Recheck labels and head just
before labelling; normal queue processing rechecks them before merging.
An operator's removal remains an opt-out across dependency updates until an
operator explicitly re-adds the label. An automated failure can be retried
after a different verified Dependabot head, but only when trusted failed-head
evidence and a later head-update event establish that it is fresh. Ambiguous
older history fails closed.

### Verify the replacement trigger

Validate the new workflows locally, then verify in a controlled environment
that GitHub starts the trusted classification job using the replacement
event, binds it to the correct candidate, and dispatches the guarded queue.
If the test requires deployment, keep it as a post-deployment check and
report it as incomplete until observed. Do not treat a YAML parse or a
mocked event as proof of GitHub startup.

## Risks / Trade-offs

- **Untested major-version behavior** -> Required unit, build, and Preview E2E
  checks reduce but do not eliminate regressions; document the `no-auto-merge`
  opt-out and rollback.
- **Repeated relabelling or stale eligibility** -> Require verifiable history,
  bounded recovery, exact-head evidence, and fresh checks; fail closed when
  evidence is missing.
- **Dispatch context or artifact spoofing** -> Validate actual GitHub workflow
  and artifact metadata and never rely on PR-controlled inputs as proof.
- **CI approval or GitHub startup failure** -> Preserve waiting state and
  actionable diagnostics; do not bypass protections.

## Migration Plan

Merge the reviewed workflow and spec change through normal required checks.
After deployment, execute and observe the bounded reclassification, including
the previously open major PR, without manually bypassing its checks. Verify
that a passing candidate proceeds and that an ineligible or failed candidate
does not. Roll back the policy through a reviewed change if needed; retain
branch protection and remove `auto-merge` or apply `no-auto-merge` to stop an
individual candidate.
