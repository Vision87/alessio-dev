# continuous-integration Specification

## Purpose

Provides consistent, repository-owned validation for application changes before
they are merged, independent of the Dependabot-specific merge queue.

## Requirements

### Requirement: Pull requests receive standard CI validation

The repository SHALL run linting, unit tests, and a production build for
pull requests targeting the default branch and SHALL expose each result as a
visible workflow check.

#### Scenario: Pull request validation succeeds

- **WHEN** a pull request targeting the default branch is opened, updated, or
  reopened
- **THEN** the workflow installs the locked dependencies and runs linting,
  unit tests, and the production build, reporting success only when all pass

#### Scenario: Pull request validation fails

- **WHEN** dependency installation, linting, unit tests, or the production
  build fails
- **THEN** the corresponding workflow check fails and identifies the failed
  validation stage

### Requirement: Standard CI does not expose write credentials to application checks

The standard CI validation SHALL run application-controlled commands with
read-only repository permissions and SHALL not expose credentials capable of
mutating pull requests, branches, deployments, or repository settings.

#### Scenario: Untrusted pull request code is validated

- **WHEN** standard CI executes code from a pull request
- **THEN** the validation steps have only the minimum read access needed to
  checkout and install the repository
