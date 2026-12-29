# Tasks

## 1. Add proposal branch automation

- [x] 1.1 Update `.github/prompts/opsx-propose.prompt.md` to create and switch
  `spec/<change-name>` from `main` before `openspec new change`, and verify
  the branch command precedes artifact creation
- [x] 1.2 Update `.github/skills/openspec-propose/SKILL.md` with matching
  branch semantics and Git command permission, and verify the prompt and skill
  describe identical conflict, duplicate-branch, and local-change behavior

## 2. Configure Dependabot-only classification

- [x] 2.1 Add `.github/dependabot.yml` for weekly npm and GitHub Actions updates
  targeting `main`, grouping patch/minor updates, and verify the configuration
  parses and leaves major updates separate
- [x] 2.2 Add `.github/workflows/triage-label.yml` with label creation,
  opt-out handling, Dependabot authorship checks, complete changed-file checks,
  supported-path rules, and major npm/Actions classification; verify the
  workflow YAML parses and human pull requests cannot become candidates
- [x] 2.3 Verify the label workflow adds `auto-merge` and dispatches the merge
  workflow only for eligible Dependabot pull requests, while leaving rejected
  and opted-out pull requests unchanged

## 3. Add guarded merge automation

- [x] 3.1 Add `.github/workflows/triage-merge.yml` with serialized selection,
  default-branch rebase, and explicit handling for conflicts and push errors;
  verify the workflow YAML parses and failed rebases cannot merge
- [x] 3.2 Implement the isolated npm validation job using `npm ci`,
  `npm run lint`, `npm test`, and `npm run build`; verify each command runs
  without a write-capable triage credential
- [x] 3.3 Implement head/base stability rechecks, exact-head squash merging,
  label removal/reporting, and follow-up dispatch; verify stale heads or bases
  skip merging and retain no stale validation result
- [x] 3.4 Implement the idempotent Dependabot rebase fallback keyed by source
  head SHA; verify denied Dependabot pushes request one rebase comment while
  denied human pushes remain failures

## 4. Validate the complete change

- [x] 4.1 Run `openspec validate "adapt-openspec-pr-triage-automation"
  --type change --strict` and resolve all artifact
  validation errors
- [x] 4.2 Run the repository-supported `npm run lint`, `npm test`, and
  `npm run build` checks, record the pre-existing ESLint failures, and verify
  the final diff contains no application runtime changes
