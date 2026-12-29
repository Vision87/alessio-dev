# pr-triage-automation Specification

## Purpose

Provides guarded, repository-scoped pull-request triage that automatically
processes only eligible Dependabot updates while preserving explicit opt-out,
validation, and credential-isolation safeguards.

## Requirements

### Requirement: Dependabot-only candidate classification

The label workflow SHALL add `auto-merge` only to non-draft pull requests
targeting `main` whose commits are all authored by Dependabot and whose changed
files are limited to supported dependency manifests, lockfiles, or GitHub
Actions workflow files. It SHALL reject incomplete changed-file listings,
unsupported files, mixed authorship, and the `no-auto-merge` opt-out label.

#### Scenario: Eligible Dependabot update

- **WHEN** a non-draft Dependabot pull request targets `main`, contains only
  supported files, has complete metadata, and lacks `no-auto-merge`
- **THEN** the workflow adds `auto-merge` and starts the guarded merge flow

#### Scenario: Human pull request

- **WHEN** a pull request is not authored by Dependabot
- **THEN** the workflow does not add `auto-merge`, regardless of its size or
  changed paths

#### Scenario: Unsupported or mixed update

- **WHEN** a Dependabot pull request contains a human-authored commit, an
  unsupported file, incomplete file metadata, an unsupported base branch, or
  `no-auto-merge`
- **THEN** the workflow leaves the pull request without `auto-merge`

### Requirement: Guarded rebase and validation

The merge workflow SHALL rebase the selected pull request onto the current
default branch, run `npm ci`, `npm run lint`, `npm test`, and `npm run build`
on the rebased commit, and merge only after all checks pass.

#### Scenario: Checks pass on a rebased head

- **WHEN** an eligible pull request rebases cleanly and all npm checks pass
- **THEN** the workflow re-checks the pull request and base head before
  approving and squash-merging the exact validated commit

#### Scenario: Rebase or check fails

- **WHEN** rebasing conflicts or any validation command fails
- **THEN** the workflow does not merge, removes `auto-merge`, and reports the
  failed stage

### Requirement: Head and base stability

The merge workflow MUST NOT merge when the pull request head or default branch
has changed after validation.

#### Scenario: Pull request changes during checks

- **WHEN** the pull request head or default branch moves while validation runs
- **THEN** the workflow skips the merge and starts a fresh triage run without
  merging the stale validation result

### Requirement: Dependabot rebase fallback

When a local rebase succeeds but a force-push is denied for a Dependabot
pull request, the workflow SHALL request `@dependabot rebase` instead of
reporting a false failure. The request SHALL be idempotent for the source head
commit.

#### Scenario: First denied Dependabot push

- **WHEN** a Dependabot branch rebases successfully but cannot be pushed and
  no matching request marker exists
- **THEN** the workflow posts one `@dependabot rebase` comment containing a
  source-head marker and ends without attempting checks or a merge

#### Scenario: Duplicate denied push

- **WHEN** the same source head already has a matching fallback marker
- **THEN** the workflow posts no duplicate comment and ends without a false
  failure

#### Scenario: Human push denial

- **WHEN** a non-Dependabot branch cannot be force-pushed after rebase
- **THEN** the workflow reports the push failure and does not invoke Dependabot

### Requirement: Privileged credential isolation

The triage workflows MUST NOT execute pull-request code with a write-capable
credential. The validation job SHALL use read-only access, and write-capable
operations SHALL be limited to trusted workflow steps.

#### Scenario: Validation runs untrusted code

- **WHEN** the rebased pull request is checked
- **THEN** the runner has no write-capable triage credential available to the
  checkout, dependency installation, lint, test, or build commands
