# reliable-pr-triage Specification

## Purpose

Provides a deterministic Dependabot pull-request merge queue that repairs
lockfile drift, validates the exact candidate commit, and reports handled
failures without leaving queue state ambiguous.

## Requirements

### Requirement: Candidate lockfiles are normalized before validation

The merge workflow SHALL detect and repair package-manager lockfile drift
after rebasing an eligible candidate onto the default branch. The repair SHALL
be limited to the lockfile, SHALL be committed to the candidate branch before
validation, and SHALL cause validation to run against the resulting commit.

#### Scenario: Stale npm lockfile is repaired

- **WHEN** an eligible candidate is based on the current default branch but
  `npm ci` would reject its `package-lock.json` as incomplete
- **THEN** the workflow regenerates the lockfile without changing manifest
  files, pushes the repair to the candidate branch, and validates the repaired
  head

#### Scenario: Lockfile repair cannot be pushed

- **WHEN** the workflow cannot push a required lockfile repair to a Dependabot
  branch
- **THEN** it requests a Dependabot rebase, skips validation and merging for
  that run, and records an idempotent retry marker

### Requirement: Major npm updates require manual review

The label workflow SHALL NOT add `auto-merge` to Dependabot pull requests
whose update type is a semver-major npm dependency update. Patch and minor npm
updates and eligible GitHub Actions updates SHALL continue through the existing
candidate checks.

#### Scenario: Major npm update is rejected

- **WHEN** Dependabot reports a semver-major npm update that otherwise changes
  only supported dependency files
- **THEN** the workflow leaves the pull request without the `auto-merge` label

#### Scenario: Minor npm update remains eligible

- **WHEN** Dependabot reports a semver-minor npm update that passes authorship,
  file-scope, draft, base-branch, and opt-out checks
- **THEN** the workflow adds `auto-merge` and starts guarded validation

### Requirement: Failed candidates are reported without false workflow failure

The merge workflow SHALL remove `auto-merge`, post the failed validation,
required check, or terminal merge step and run URL on the pull request, and
emit an error annotation. The reporting job SHALL complete successfully after
those actions complete. Pending, missing, or approval-blocked checks SHALL be
reported as waiting rather than as candidate failures.

#### Scenario: Validation failure is reported

- **WHEN** a candidate fails lockfile installation, linting, tests, or build
- **THEN** the workflow removes `auto-merge`, comments with the failed step,
  emits an error annotation, and the report job succeeds

#### Scenario: CI requires approval

- **WHEN** a required check cannot run until an operator approves it
- **THEN** the workflow leaves the pull request labelled and unmerged, reports
  the approval blocker without repeated duplicate comments, and resumes
  evaluation after the check changes

#### Scenario: Required-check lookup is unavailable

- **WHEN** required-check information cannot be retrieved
- **THEN** the workflow leaves the candidate labelled and unmerged, reports
  the blocker, and retries rather than treating missing evidence as success

#### Scenario: Reporting action fails

- **WHEN** label removal or failure commentary cannot be completed
- **THEN** the report job fails and exposes the reporting error

### Requirement: Queue processing is serialized and retryable

The merge workflow SHALL process at most one candidate at a time, SHALL merge
only the exact head and default-branch revisions that passed validation, and
SHALL trigger a follow-up queue attempt after a successful merge or a
non-terminal skip. Waiting for required checks SHALL not indefinitely prevent
other eligible candidates from being processed.

#### Scenario: Candidate changes during validation

- **WHEN** the candidate head or default branch changes after validation
- **THEN** the workflow skips the merge and schedules a fresh queue attempt

#### Scenario: Successful merge advances the queue

- **WHEN** the validated candidate still has the required label and both
  revisions are unchanged
- **THEN** the workflow squash-merges the exact validated head and schedules the
  next eligible candidate

#### Scenario: Concurrent trigger observes an active run

- **WHEN** multiple label, push, or dispatch events request triage processing
- **THEN** only the serialized queue run performs selection, validation, or
  merging, and later requests do not merge a stale validation result

#### Scenario: Waiting candidate resumes

- **WHEN** an eligible labelled candidate is waiting and its required checks
  change or a recovery retry occurs
- **THEN** the workflow re-evaluates the candidate and only merges after all
  required validations and current eligibility checks pass

#### Scenario: Another candidate is ready

- **WHEN** one candidate is waiting for checks and another eligible candidate
  can be evaluated
- **THEN** the waiting candidate does not indefinitely block the other
  candidate from being processed

#### Scenario: Candidate opts out while waiting

- **WHEN** the candidate is closed, becomes a draft, loses `auto-merge`, or
  gains `no-auto-merge` while waiting
- **THEN** subsequent retries do not merge it
