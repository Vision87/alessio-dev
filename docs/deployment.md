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

## Production flow

The existing Vercel Git integration is the single production deployment path.
When a pull request merges into `main`, Vercel creates a Production deployment
for the resulting commit and reports its status back to GitHub. Do not add a
second GitHub Actions deploy trigger, since that would create duplicate
deployments.
