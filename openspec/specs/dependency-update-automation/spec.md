# dependency-update-automation Specification

## Purpose

Keeps npm dependencies and GitHub Actions references current through scheduled
Dependabot updates while retaining separate reviewability for major changes
and compatibility with guarded pull-request triage.

## Requirements

### Requirement: Scheduled npm dependency updates

The repository SHALL configure weekly Dependabot updates for the npm ecosystem
rooted at `/`, targeting `main`.

#### Scenario: Weekly npm scan

- **WHEN** the weekly Dependabot schedule runs
- **THEN** Dependabot checks the repository's `package.json` and
  `package-lock.json` dependencies and opens updates against `main`

### Requirement: Scheduled GitHub Actions updates

The repository SHALL configure weekly Dependabot updates for GitHub Actions
references in `.github/workflows/`, targeting `main`.

#### Scenario: Weekly Actions scan

- **WHEN** the weekly Dependabot schedule runs
- **THEN** Dependabot checks workflow action versions and opens updates
  against `main`

### Requirement: Grouped non-major updates

Patch and minor updates SHALL be grouped by ecosystem, while major updates
remain separately reviewable and eligible for the guarded triage policy when
they meet its requirements.

#### Scenario: Major update remains separate

- **WHEN** Dependabot finds a major-version update
- **THEN** it excludes that update from grouped patch/minor pull requests and
  leaves it independently reviewable
