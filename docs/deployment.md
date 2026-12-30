# Deployment

## Validation flow

Pull requests run the repository CI workflow for linting, Jest, and the
production build. Vercel creates a Preview deployment for the pull request.
When Vercel reports that Preview deployment as successful, the `Preview E2E`
workflow runs Playwright against the deployed URL. The required check is named
`Playwright preview validation`.

Because Preview deployments use Vercel Deployment Protection, create a Vercel
Protection Bypass for Automation secret and store it in GitHub as
`VERCEL_AUTOMATION_BYPASS_SECRET`. The workflow sends the bypass and
cookie-setting headers so browser navigation remains authenticated for the
test session.

The Playwright suite covers the English, Italian, and Japanese routes at
desktop and mobile viewports. Screenshot baselines are stored with the test
suite and should be updated deliberately with `npm run test:e2e:update`.

## Dependabot triage flow

The `Triage: label` workflow classifies only eligible, non-draft Dependabot
updates and adds `auto-merge`. `Triage: merge` rebases the exact candidate,
normalizes only `package-lock.json` when needed, and dispatches
`Triage: candidate validation` with read-only credentials for `npm ci`, lint,
Jest, and build.

The merge is attempted only when the current PR head and `main` are unchanged
and all applicable required checks pass for the current candidate. Missing,
pending, failed-to-start, or approval-blocked checks leave `auto-merge` in
place. `Triage: retry` revisits candidates after CI, Preview E2E, status, or
check-run changes and performs a bounded scheduled recovery sweep. Review the
PR Checks page and the linked workflow run when approval is required; approve
or rerun the blocked workflow, and the next retry will re-evaluate it.

If a candidate changes or provenance cannot be verified, triage fails closed
and waits for a fresh classification or Dependabot update. The
`no-auto-merge` label opts a PR out at every retry stage.

## Production flow

The existing Vercel Git integration is the single production deployment path.
When a pull request merges into `main`, Vercel creates a Production deployment
for the resulting commit and reports its status back to GitHub. Do not add a
second GitHub Actions deploy trigger, since that would create duplicate
deployments.
