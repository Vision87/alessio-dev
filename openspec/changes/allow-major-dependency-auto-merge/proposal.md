# Proposal

## Why

Major npm dependency updates currently require manual review even when the
same required CI and Preview browser checks used for other updates pass.
Allowing them through the guarded triage flow can reduce maintenance while
retaining those checks and the existing opt-out.

## What Changes

- Allow eligible Dependabot major npm updates into the existing guarded
  auto-merge queue, without weakening authorship, file-scope, provenance,
  credential isolation, required-check, or head/base safeguards.
- Reclassify already-open Dependabot updates after the policy is deployed,
  including updates that previously lacked `auto-merge`, using the same
  eligibility checks as newly updated pull requests.
- Replace blocked `pull_request_target` triggers with trusted classification
  and recovery triggers without changing GitHub's event security policy.
- Keep major updates in separate pull requests and document the residual risk
  of changes not covered by automated checks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reliable-pr-triage`: Permit guarded major npm updates and reclassify existing
  candidates without bypassing eligibility or validation.

## Impact

- Dependabot classification, reclassification and triage workflows, related
  tests, and operational documentation.
- Required CI and Preview checks remain authoritative; no branch protection
  bypass or untrusted execution with write credentials is introduced.
