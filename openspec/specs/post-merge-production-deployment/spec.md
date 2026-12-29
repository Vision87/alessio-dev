# post-merge-production-deployment Specification

## Purpose

Makes the existing Vercel Git production release path explicit and auditable
by preserving its deployment after changes reach the default branch.

## Requirements

### Requirement: Merged changes receive a Vercel production deployment

The deployment integration SHALL create a Vercel Production deployment for
the commit that reaches the default branch after a pull request is merged,
without requiring a second repository-side production trigger.

#### Scenario: Pull request merges into the default branch

- **WHEN** a pull request is merged into the default branch
- **THEN** Vercel creates a Production deployment for the resulting default
  branch commit and reports its deployment status to GitHub

#### Scenario: Pull request closes without merging

- **WHEN** a pull request is closed without merging
- **THEN** no Production deployment is created for the pull request head

#### Scenario: Production deployment fails

- **WHEN** Vercel cannot build or publish the resulting default branch commit
- **THEN** GitHub receives a failed deployment status and the failure remains
  visible for an operator to retry through the existing Vercel integration

### Requirement: Production deployment is not duplicated by repository automation

The release configuration SHALL use one production deployment trigger for a
merged change and SHALL document that the Vercel project must not also
automatically deploy the default branch.

#### Scenario: Production deployment is reported once

- **WHEN** a pull request is merged into the default branch
- **THEN** exactly one Vercel Production deployment is associated with the
  resulting default branch commit and no repository workflow initiates a
  duplicate production deployment
