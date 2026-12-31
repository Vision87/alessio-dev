# Spec Delta

## ADDED Requirements

### Requirement: Classification remains available without restricted events

The repository SHALL classify eligible Dependabot updates using trusted
workflow execution without requiring the `pull_request_target` event or an
exception to GitHub's default event policy. Classification SHALL resolve
current PR identity and candidate eligibility independently, and SHALL NOT
execute untrusted PR code with write-capable credentials. The repository SHALL
provide recovery when a classification trigger is missed or unavailable.

#### Scenario: Dependency CI completes

- **WHEN** a Dependabot candidate's CI run completes
- **THEN** trusted classification re-evaluates the current candidate before
  adding a label or starting guarded triage

#### Scenario: Classification trigger is missed

- **WHEN** the normal classification trigger is unavailable or missed
- **THEN** a recovery mechanism can re-evaluate the current candidate without
  relaxing its eligibility or provenance checks

### Requirement: Major npm updates are eligible for guarded triage

The label workflow SHALL classify semver-major Dependabot npm updates under
the same eligibility, validation, and opt-out safeguards as other supported
updates. Major updates SHALL remain separate from grouped patch and minor
updates. A major update SHALL merge only after the current candidate passes
the applicable required checks, including Preview browser validation.

#### Scenario: Major npm update is eligible

- **WHEN** a semver-major Dependabot npm update passes the existing authorship,
  provenance, file-scope, draft, base-branch, and opt-out checks
- **THEN** the workflow adds `auto-merge` and starts guarded validation

#### Scenario: Minor npm update remains eligible

- **WHEN** a semver-minor Dependabot npm update passes the same candidate checks
- **THEN** the workflow adds `auto-merge` and starts guarded validation

#### Scenario: Required preview validation is unavailable

- **WHEN** a major candidate's required Preview browser check is pending,
  missing, or awaiting approval
- **THEN** the candidate remains unmerged and retains `auto-merge` while waiting

#### Scenario: Required validation fails

- **WHEN** a major candidate fails validation or a required check
- **THEN** the workflow does not merge it and reports the failure using the
  existing failure path

### Requirement: Existing dependency updates are reclassified safely

After deployment of the major-update policy, the repository SHALL reclassify
already-open Dependabot updates that previously lacked `auto-merge`, using the
same eligibility and provenance requirements as new candidates. Repeated
recovery SHALL NOT re-add a label removed after a validation failure or
override an explicit opt-out. Reclassification SHALL fail closed when current
eligibility or metadata cannot be established.

#### Scenario: Existing major update qualifies

- **WHEN** an already-open major npm update satisfies the current candidate
  checks after policy deployment
- **THEN** it enters the same guarded validation queue as a newly opened
  eligible update

#### Scenario: Existing update is ineligible or opted out

- **WHEN** an existing update is a draft, closed, unsupported, lacks trusted
  provenance, or carries `no-auto-merge`
- **THEN** reclassification does not add `auto-merge` or merge it

#### Scenario: Eligibility cannot be determined

- **WHEN** classification metadata or provenance is unavailable or stale
- **THEN** reclassification does not add `auto-merge` and reports a recovery
  path

#### Scenario: Label was removed after a failure

- **WHEN** a candidate's `auto-merge` label was removed after validation failed
- **THEN** recovery does not automatically re-add it and retry the failed
  candidate without a fresh qualifying update or operator action

#### Scenario: An operator removes the label

- **WHEN** an operator removes `auto-merge`
- **THEN** subsequent dependency updates do not restore it without explicit
  operator action

## REMOVED Requirements

### Requirement: Major npm updates require manual review

**Reason**: Major npm updates are now eligible for the same guarded triage
policy as other dependency updates.

**Migration**: Use the major-update guarded triage and existing-candidate
reclassification requirements above.
