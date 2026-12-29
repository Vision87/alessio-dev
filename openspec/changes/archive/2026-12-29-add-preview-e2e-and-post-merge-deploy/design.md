# Design

## Context

The repository currently has Dependabot-specific validation embedded in
`triage-merge.yml`, but no general pull-request CI workflow and no browser
test tooling. The Next.js application statically exports a multilingual
portfolio with `en`, `it`, and `jp` locale roots. Vercel configuration is
present in the repository, while the Vercel project integration settings and
deploy-hook URL are external configuration.

## Goals / Non-Goals

**Goals:**

- Separate general CI from Dependabot queue behavior.
- Validate the deployed Preview artifact rather than only a local build.
- Keep visual baselines deterministic and reviewable in Git.
- Make preview validation a required merge check.
- Trigger production deployment explicitly after a successful merge.

**Non-Goals:**

- Do not change application routes, content, localization behavior, or runtime
  APIs.
- Do not replace the existing Dependabot triage queue.
- Do not introduce a third-party visual testing service.
- Do not make production deployment happen before merge.

## Decisions

### Use separate workflows for standard CI, preview validation, and production release

Standard CI will run lint, Jest, and the production build on pull requests.
Preview validation will be triggered by Vercel's successful
`deployment_status` event and will use its deployment URL. Production release
will listen for merged pull requests and invoke the deploy hook.

Keeping these paths separate makes failures attributable and prevents the
Dependabot queue from becoming the only source of application validation.

### Use Playwright's repository-owned Chromium screenshots

The project will use `@playwright/test` with Chromium and committed
`toHaveScreenshot` baselines. Initial coverage will include all three locale
roots, one desktop viewport, and one mobile viewport, with animations and
unstable rendering inputs controlled by the test setup.

This avoids a new external service and keeps visual changes reviewable in pull
requests. Additional browsers or visual providers can be added later without
changing the required preview contract.

### Trigger preview tests from successful Vercel deployment status

The preview workflow will accept only successful Vercel Preview deployment
statuses and use the event's environment URL. Because the project uses
Deployment Protection, the workflow will send the
`VERCEL_AUTOMATION_BYPASS_SECRET` through Playwright's protection-bypass and
cookie-setting headers. It will use concurrency keyed by the pull request or
deployment identity so a newer preview does not leave an older test run as the
authoritative result.

The workflow will install Playwright's browser dependencies, retain traces and
screenshots on failure, and expose a stable check name configured as required
by branch protection.

### Integrate with Vercel's existing Git deployment

The repository will not add a second production trigger. Vercel's existing Git
integration already creates Preview deployments for pull requests and
Production deployments for commits reaching `main`. The implementation will
consume the Preview `deployment_status` event for browser validation and
document the existing Production behavior as the single release path.

## Risks / Trade-offs

- **Preview event lacks a usable URL** -> Fail the validation workflow clearly
  instead of running tests against an inferred or stale domain.
- **Preview Deployment Protection blocks CI** -> Store a dedicated Vercel
  automation-bypass secret in GitHub and send it only to the Playwright job;
  never expose it to application-controlled build commands.
- **Visual snapshots vary with fonts or animation timing** -> Wait for
  network/font readiness, disable motion in test setup, use fixed viewports,
  and keep the initial browser matrix narrow.
- **A deployment status arrives for an outdated preview** -> Key concurrency
  by deployment or pull request and require the status to reference the
  current pull-request preview before treating it as authoritative.
- **Vercel integration changes outside the repository** -> The deployment
  documentation and observed GitHub deployment records make the required
  integration explicit.
- **Required check never appears when preview deployment is unavailable** ->
  Treat missing or failed preview deployment as a failing release signal
  rather than silently bypassing the required check.
