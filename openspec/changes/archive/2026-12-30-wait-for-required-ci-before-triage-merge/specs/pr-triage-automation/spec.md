# Spec Delta

## MODIFIED Requirements

### Requirement: Dependabot-only candidate classification

The label workflow SHALL add `auto-merge` only to non-draft Dependabot pull
requests targeting `main` whose commits are authored by Dependabot, except for
lockfile-only normalization commits independently verified as produced by
trusted triage for that exact candidate. Changed files SHALL be limited to
supported dependency manifests, lockfiles, or GitHub Actions workflow files.
The workflow SHALL reject incomplete metadata, unsupported files, unverified
mixed authorship, and the `no-auto-merge` opt-out label. Merge retries SHALL
re-establish the same eligibility before proceeding.

#### Scenario: Eligible Dependabot update

- **WHEN** a non-draft Dependabot pull request targets `main`, contains only
  supported files, has complete metadata, and lacks `no-auto-merge`
- **THEN** the workflow adds `auto-merge` and starts the guarded merge flow

#### Scenario: Verified triage normalization

- **WHEN** an otherwise eligible Dependabot pull request includes a
  lockfile-only normalization commit independently verified as produced by
  trusted triage for that exact candidate
- **THEN** that commit alone does not disqualify the pull request

#### Scenario: Human pull request

- **WHEN** a pull request is not authored by Dependabot
- **THEN** the workflow does not add `auto-merge`, regardless of its size or
  changed paths

#### Scenario: Unsupported or mixed update

- **WHEN** a Dependabot pull request contains a human-authored commit, a
  purported triage commit without verifiable trusted provenance, an
  unsupported file, incomplete metadata, an unsupported base branch, or
  `no-auto-merge`
- **THEN** the workflow does not add `auto-merge` or proceed with a merge

#### Scenario: Candidate changes after provenance verification

- **WHEN** the candidate changes after its normalization commit was verified
- **THEN** the workflow re-establishes eligibility and provenance for the
  current candidate before proceeding

### Requirement: Guarded rebase and validation

The merge workflow SHALL rebase the selected pull request onto the current
default branch, run `npm ci`, `npm run lint`, `npm test`, and `npm run build`
on the rebased commit, and merge only after those checks and all applicable
required pull-request checks succeed for the current candidate.

#### Scenario: Checks pass on a rebased head

- **WHEN** an eligible pull request rebases cleanly, all npm checks pass, and
  all applicable required pull-request checks succeed for that candidate
- **THEN** the workflow re-checks the pull request and base head before
  approving and squash-merging the exact validated commit

#### Scenario: Rebase or check fails

- **WHEN** rebasing conflicts or any validation command fails
- **THEN** the workflow does not merge, removes `auto-merge`, and reports the
  failed stage

#### Scenario: Required check is not yet available

- **WHEN** an applicable required check is pending, missing, or awaiting
  approval
- **THEN** the workflow does not merge and preserves the `auto-merge` label

#### Scenario: Required check fails

- **WHEN** an applicable required check fails for the current candidate
- **THEN** the workflow does not merge, removes `auto-merge`, and reports the
  failed check

#### Scenario: Checks belong to a superseded candidate

- **WHEN** a required check passed only for an older candidate or is from an
  untrusted check provider
- **THEN** that result does not authorize the current candidate to merge
