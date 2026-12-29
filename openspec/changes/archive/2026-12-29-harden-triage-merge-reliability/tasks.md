# Tasks

## 1. Harden candidate classification

- [x] 1.1 Update `.github/workflows/triage-label.yml` so semver-major npm
  updates remain manual-review pull requests, and verify a major npm fixture
  is not labelled `auto-merge` while eligible patch/minor fixtures still are
- [x] 1.2 Preserve Dependabot authorship, supported-file, draft, base-branch,
  and opt-out gates, and verify rejected candidates do not dispatch
  `triage-merge.yml`

## 2. Normalize and publish candidate lockfiles

- [x] 2.1 Extend the privileged rebase job to run the repository lockfile-only
  installation with scripts disabled and verify manifest files remain
  unchanged
- [x] 2.2 Commit and force-with-lease push only an allowed lockfile repair,
  record the resulting head SHA, and verify unexpected changed paths stop the
  candidate without validation
- [x] 2.3 Reuse the idempotent Dependabot rebase fallback when a repair cannot
  be pushed, and verify the workflow requests one retry marker and skips merge
  checks for that run
- [x] 2.4 Validate `npm ci` and the existing lint, test, and build commands
  against the published repaired head, and verify no write-capable credential
  is available in the validation job

## 3. Make queue and failure handling deterministic

- [x] 3.1 Preserve serialized queue execution while making no-candidate,
  changed-candidate, invalidated-candidate, successful-merge, and fallback
  paths explicit, and verify duplicate triggers cannot merge stale results
- [x] 3.2 Re-check the candidate label, head SHA, and default-branch SHA after
  validation, use the exact validated head for squash merge, and verify stale
  heads schedule a fresh queue attempt instead of merging
- [x] 3.3 Update failure reporting to remove the label, comment with the
  failed step and run URL, emit an error annotation, and finish successfully
  only when reporting actions succeed
- [x] 3.4 Dispatch the next queue attempt after successful merges and
  non-terminal skips, and verify an eligible later candidate is not stranded

## 4. Validate the complete change

- [x] 4.1 Run workflow syntax/static checks and inspect the rendered job
  conditions for permissions, credentials, outputs, and failure paths
- [x] 4.2 Run `openspec validate "harden-triage-merge-reliability" --type
  change --strict` and resolve all artifact validation errors
- [x] 4.3 Exercise dry-run or controlled workflow fixtures for stale lockfiles,
  major npm updates, failure reporting, stale-head rechecks, and queue
  advancement without merging an unintended pull request
