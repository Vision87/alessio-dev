# Tasks

## 1. Standard CI

- [x] 1.1 Add a pull-request CI workflow that installs with `npm ci`, runs `npm run lint`, `npm test -- --runInBand`, and `npm run build`, and verify each command is represented by a passing or failing workflow check.
- [x] 1.2 Configure the standard CI workflow with read-only permissions and no write-capable secrets, then verify its application-controlled steps cannot mutate repository or pull-request state.

## 2. Playwright browser and visual testing

- [x] 2.1 Add `@playwright/test`, Playwright configuration, browser installation commands, and package scripts, then verify the test project starts successfully on the supported Node.js version.
- [x] 2.2 Add localized smoke tests for `/en/`, `/it/`, and `/jp/` covering successful rendering, document language, primary navigation, and locale switching, then verify they pass against a local production server.
- [x] 2.3 Add deterministic desktop and mobile visual assertions for the localized portfolio, including motion/font stabilization, then generate and review committed Chromium baselines with the Playwright update command.
- [x] 2.4 Add failure artifact retention for screenshots, traces, and test reports, then verify a deliberately failing assertion produces downloadable workflow artifacts.

## 3. Preview deployment validation

- [ ] 3.1 Add a workflow triggered by successful Vercel Preview `deployment_status` events, validate the deployment URL and pull-request association, and verify invalid or non-preview events do not run as passing tests.
- [ ] 3.2 Run the Playwright suite against the accepted preview URL with concurrency protection for superseded deployments, use the Vercel automation-bypass secret for protected previews, and verify the workflow reports a stable required check and fails when browser or visual tests fail.
- [x] 3.3 Configure repository branch protection to require the preview validation check and document the required Vercel preview-status integration, then verify a pull request cannot merge without a successful preview check.

## 4. Post-merge production deployment

- [x] 4.1 Integrate with the existing Vercel Git deployment flow and document that merged commits on `main` are the production deployment source, then verify the integration reports Production deployment statuses to GitHub.
- [x] 4.2 Keep production deployment out of repository workflows so the existing Vercel integration remains the single production trigger, then verify no duplicate production workflow is configured.
- [x] 4.3 Verify a merged pull request produces exactly one Vercel Production deployment for its merge commit, using the existing GitHub deployment records as evidence.

## 5. Integrated validation

- [x] 5.1 Run the existing lint, Jest, and production build checks together with the local Playwright suite, and verify all repository-owned validation passes.
- [ ] 5.2 Exercise the preview-to-merge-to-production flow with a test pull request or controlled dry run, and verify preview checks gate merging while the existing Vercel integration deploys the merged commit exactly once.
