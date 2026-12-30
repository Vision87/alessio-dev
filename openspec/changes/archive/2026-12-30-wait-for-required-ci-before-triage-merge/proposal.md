# Proposal

## Why

Merge triage can attempt to merge a Dependabot pull request after its own
validation passes but before the required pull-request and Preview checks are
available. GitHub then rejects the merge, and triage incorrectly removes the
`auto-merge` label as though validation failed.

## What Changes

- Gate automated merges on the current candidate's required GitHub checks as
  well as the existing rebased-candidate validation.
- Keep candidates labelled and unmerged when checks are pending, missing, or
  awaiting approval; report actionable blockers and retry as checks change.
- Preserve failure reporting for genuinely failed checks and revalidate the
  candidate and base revisions before merging.
- Avoid queue starvation, uncontrolled retries, and duplicate blocker reports.
- Handle CI runs that do not start after triage publishes a rebased or
  normalized commit, without bypassing GitHub's approval and protection rules.
- Recognize only independently verified triage-generated lockfile commits
  as an exception to Dependabot-only commit authorship; continue to reject
  unverified mixed authorship.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pr-triage-automation`: Require the applicable pull-request checks to succeed
  before the existing guarded merge can proceed.
- `reliable-pr-triage`: Distinguish pending or unavailable checks from actual
  failures and resume waiting candidates without starving the queue.

## Impact

- GitHub Actions triage workflows, required-check inspection, and retry events.
- Repository branch protection and Preview validation remain authoritative;
  no protection bypass or privileged execution of pull-request code is added.
- Focused workflow tests and deployment/triage documentation may need updates.
