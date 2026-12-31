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
updates and adds `auto-merge`. This includes individual major npm updates;
grouped major updates remain ineligible. Automated checks reduce risk but
cannot detect every breaking dependency change. `Triage: merge` rebases the
exact candidate, normalizes only `package-lock.json` when needed, and dispatches
`Triage: candidate validation` with read-only credentials for `npm ci`, lint,
Jest, and build.

Classification runs from trusted default-branch code after PR CI completes and
also on pushes to `main`, on a bounded schedule, and by manual dispatch.
The scheduled sweep rotates through open Dependabot PRs, including unlabelled
ones that existed before deployment. Classification independently checks the
current head, supported files, provenance, label history, and update metadata
from verified Dependabot commits; it does not execute candidate code. The CI
to classification to retry `workflow_run` chain stays within GitHub's
three-level limit; explicit workflow dispatches and scheduled recovery provide
fallbacks when events are missed or CI never starts.

The merge is attempted only when the current PR head and `main` are unchanged
and all applicable required checks pass for the current candidate. Missing,
pending, failed-to-start, or approval-blocked checks leave `auto-merge` in
place. `Triage: retry` revisits candidates after CI, Preview E2E, status, or
check-run changes and performs a bounded scheduled recovery sweep. Review the
PR Checks page and the linked workflow run when approval is required; approve
or rerun the blocked workflow, and the next retry will re-evaluate it.

If a candidate changes or provenance cannot be verified, triage fails closed
and waits for a fresh classification or Dependabot update. Inspect the
`Triage: label` run summary for metadata or history failures. Request a fresh
Dependabot update if its signed metadata or normalization provenance is
unavailable, then retry with:

```sh
gh workflow run triage-label.yml --ref main -f pr=30
```

Replace `30` with the candidate PR number. An operator's removal of
`auto-merge` remains an opt-out across dependency updates. After an automated
failure removes the label, triage can reconsider a different verified
Dependabot head when a later force-push and trusted failed-head evidence prove
it is a fresh update. Older, missing, expired, or ambiguous evidence fails
closed. After reviewing a failure, an operator can explicitly re-add the label;
if it is already present due to a race, remove it before re-adding it. The
`no-auto-merge` label stops triage at every retry stage. Remove that opt-out only
when the candidate should be reconsidered. Roll back the policy through a
reviewed change rather than bypassing branch protection.

After deploying this policy, inspect the scheduled or manually dispatched
classification run and confirm that an eligible existing major PR enters
guarded triage while an ineligible or failed PR does not. A controlled
`Triage: merge` dispatch with `dry_run=true` skips approval and merging, but
can rebase and update the candidate branch. Confirm the current required
checks and read-only validation before completing the post-deployment check.

## Production flow

The existing Vercel Git integration is the single production deployment path.
When a pull request merges into `main`, Vercel creates a Production deployment
for the resulting commit and reports its status back to GitHub. Do not add a
second GitHub Actions deploy trigger, since that would create duplicate
deployments.
