# Proposal

## Why

The repository currently validates linting, unit tests, and builds only inside
the Dependabot merge queue, with no general CI or browser-level validation of
the deployed preview. Production deployment is also not represented as an
explicit post-merge operation, making the release path dependent on external
Vercel configuration and vulnerable to duplicate or unverified deployments.

## What Changes

- Add general pull-request CI for linting, Jest tests, and production builds.
- Add Playwright browser tests that run against the successful Vercel Preview
  deployment for the pull request.
- Add committed Playwright visual snapshots for the localized portfolio at
  desktop and mobile viewports.
- Make preview browser and visual validation a required merge check.
- Integrate with the existing Vercel Git deployment flow so production
  deployment remains tied to merges and is not duplicated by GitHub Actions.
- Document the required Vercel/GitHub deployment-status integration.

## Capabilities

### New Capabilities

- `continuous-integration`: Run repository lint, unit-test, and build checks
  for pull requests and relevant branch updates.
- `preview-deployment-validation`: Validate successful Vercel Preview
  deployments with required Playwright smoke and visual tests across supported
  locales and responsive viewports.
- `post-merge-production-deployment`: Preserve and verify Vercel's existing
  production deployment after changes land on `main`.

### Modified Capabilities

- None.

## Impact

- Adds Playwright and browser-test configuration, test fixtures, and committed
  screenshot baselines.
- Adds GitHub Actions workflows and required-check configuration.
- Uses the existing Vercel Git integration and deployment-status events.
- Requires a Vercel Deployment Protection automation-bypass secret stored as
  `VERCEL_AUTOMATION_BYPASS_SECRET` for protected Preview testing.
- Does not change application routes, localized content, or public runtime
  APIs.
