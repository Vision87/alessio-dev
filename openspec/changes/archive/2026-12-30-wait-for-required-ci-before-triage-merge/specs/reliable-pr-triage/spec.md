# Spec Delta

## MODIFIED Requirements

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

#### Scenario: Reporting action fails

- **WHEN** label removal or failure commentary cannot be completed
- **THEN** the report job fails and exposes the reporting error

#### Scenario: CI requires approval

- **WHEN** a required check cannot run until an operator approves it
- **THEN** the workflow leaves the pull request labelled and unmerged, reports
  the approval blocker without repeated duplicate comments, and resumes
  evaluation after the check changes

#### Scenario: Required-check lookup is unavailable

- **WHEN** required-check information cannot be retrieved
- **THEN** the workflow leaves the candidate labelled and unmerged, reports
  the blocker, and retries rather than treating missing evidence as success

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

- **WHEN** the validated candidate still has the required label, both
  revisions are unchanged, and applicable required checks succeed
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
