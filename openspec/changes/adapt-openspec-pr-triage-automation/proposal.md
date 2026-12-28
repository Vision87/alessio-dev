# Proposal

## Why

The repository has OpenSpec planning workflows but no automated proposal branch
isolation or guarded pull-request triage. Bringing over the proven automation
from `Vision87/la-pessima-idea`, adapted to this Next.js/npm project, will
isolate proposal work and provide a controlled Dependabot merge path.

## What Changes

- Add proposal workflow guidance that creates `spec/<change-name>` from `main`
  before `/opsx-propose` creates planning artifacts.
- Add Dependabot-only `triage-label.yml` classification with explicit
  `auto-merge` and `no-auto-merge` labels.
- Add guarded `triage-merge.yml` rebase, validation, head-stability, and squash
  merge automation, including the Dependabot rebase fallback.
- Adapt validation to this repository's npm workflow: `npm ci`, `npm run lint`,
  `npm test`, and `npm run build`.
- Add weekly npm and GitHub Actions Dependabot configuration.
- Document the branch and pull-request triage contracts in OpenSpec specs.
- Do not add the source repository's human pull-request auto-merge rule or its
  unrelated CI workflow.

## Capabilities

### New Capabilities

- `openspec-branch-automation`: Isolates proposal planning on dedicated Git
  branches.
- `pr-triage-automation`: Classifies eligible Dependabot pull requests and
  safely validates, rebases, and merges them.
- `dependency-update-automation`: Schedules and groups repository dependency
  and GitHub Actions updates.

### Modified Capabilities

## Impact

- `.github/prompts/opsx-propose.prompt.md` and
  `.github/skills/openspec-propose/SKILL.md`
- New `.github/workflows/triage-label.yml`,
  `.github/workflows/triage-merge.yml`, and `.github/dependabot.yml`
- New OpenSpec capability specifications under `openspec/specs/`
- GitHub pull-request labels, comments, branch rebases, and automatic squash
  merges; no application runtime code or package dependencies
