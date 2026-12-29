# Proposal

## Why

The guarded Dependabot merge workflow can reject a valid candidate because
Dependabot-generated lockfiles are stale or incomplete after a rebase. It also
currently admits major npm updates to automatic merging and reports handled
candidate failures as failed workflow runs, which obscures whether triage itself
completed correctly. This change makes the merge queue deterministic and
ensures dependency failures are repaired or clearly reported before merging.

## What Changes

- Normalize `package-lock.json` after rebasing a candidate and validate the
  normalized commit with `npm ci`.
- Push lockfile-only repairs back to the candidate branch before checks and
  re-check the exact repaired head before merging.
- Stop automatically labelling major npm updates as `auto-merge` candidates;
  retain automatic handling for patch and minor updates and supported
  GitHub Actions updates.
- Make the failure-reporting job remove the label and comment successfully
  after handling a failed candidate, while preserving visible error
  annotations.
- Ensure only one triage run advances the queue at a time and that stale or
  cancelled runs do not merge or strand the next eligible candidate.
- Add focused workflow validation for stale lockfiles, rejected major updates,
  failure reporting, and queue progression.

## Capabilities

### New Capabilities

- `reliable-pr-triage`: Provides deterministic, lockfile-aware Dependabot
  candidate validation and serialized merge-queue execution.

### Modified Capabilities

## Impact

- `.github/workflows/triage-label.yml`
- `.github/workflows/triage-merge.yml`
- `.github/dependabot.yml` only if update policy needs supporting adjustments
- GitHub Actions labels, comments, branch commits, workflow status, and merge
  queue behavior
- No application runtime code, public APIs, or package dependencies
