# Design

## Context

See `proposal.md` for the motivation and scope. The repository currently has
OpenSpec prompts and skills but no proposal branch automation, Dependabot
configuration, or triage workflows. It uses Next.js 16, npm, `package-lock.json`,
ESLint, Jest, and a build script in `package.json`.

## Goals / Non-Goals

**Goals:**

- Keep proposal branch creation synchronized between the slash prompt and
  reusable skill.
- Reuse the source repository's two-pipe triage model while adapting commands
  and file rules to this repository.
- Ensure only Dependabot-authored dependency or workflow changes enter the
  automatic merge path.
- Keep validation and privileged GitHub API operations separated from untrusted
  pull-request code.

**Non-Goals:**

- Adding or changing application runtime code.
- Copying the source repository's general CI workflow.
- Auto-merging human-authored pull requests.
- Adding a backend, dependency, or test framework.

## Decisions

### Keep branch creation in proposal workflow surfaces

Update both `opsx-propose.prompt.md` and `openspec-propose/SKILL.md` so the
branch operation is documented consistently and the skill permits Git
commands. Use `git switch -c "spec/<change-name>" main`; let Git reject
conflicts and existing branches rather than stashing, overwriting, or
reusing state.

### Use two workflows for triage

Keep classification and merging separate. `triage-label.yml` owns labels,
Dependabot metadata, complete commit/file checks, and explicit dispatch.
`triage-merge.yml` owns serialization, rebase, validation, stability checks,
fallback comments, and squash merge. This preserves the source security and
failure boundaries without coupling classification to repository code
execution.

### Restrict candidates to Dependabot

Remove the source human pull-request rule. Dependabot eligibility requires
Dependabot authorship for every commit, complete changed-file metadata,
supported dependency or workflow paths, the default base branch, non-draft
state, and no opt-out label. Major npm and GitHub Actions updates remain
eligible only through these same gates.

### Adapt checks to npm

The validation job will install with `npm ci` and run the repository's existing
`npm run lint`, `npm test`, and `npm run build` scripts. No pnpm setup or
Playwright-specific steps will be introduced because this repository has no
pnpm lockfile or configured end-to-end test script.

### Preserve the Dependabot fallback

After a successful local rebase, a denied push is fatal for human branches but
requests `@dependabot rebase` for Dependabot branches. Comments use a hidden
source-head marker and the workflow token, making retries idempotent without
exposing a write-capable credential to validation.

### Configure Dependabot separately

Add weekly npm and GitHub Actions update blocks targeting `main`, grouping
patch and minor updates while leaving major updates separate. This supplies
the update stream expected by the label workflow without changing application
dependencies.

## Risks / Trade-offs

- **[Risk] Major dependency updates can still break the application despite
  green checks.** -> Keep majors separate, run the complete npm validation
  sequence, and retain the `no-auto-merge` opt-out.
- **[Risk] GitHub API file listings can be incomplete.** -> Compare the listed
  file count with the pull request's total changed-file count and reject
  incomplete candidates.
- **[Risk] A dirty checkout can block proposal creation.** -> Surface the
  native Git error and do not stash, discard, or create partial OpenSpec
  artifacts.
- **[Risk] The workflow token may not trigger follow-up workflows after writes.**
  -> Dispatch the next triage run explicitly where required.

## Migration Plan

1. Add the prompt/skill branch guidance, workflows, Dependabot configuration,
   and OpenSpec specs.
2. Validate workflow YAML and OpenSpec artifacts, then run the repository's
   lint, test, and build commands.
3. Enable the workflows on the default branch and observe a controlled
   Dependabot pull request.
4. Roll back by removing the two triage workflows and Dependabot configuration
   and reverting the proposal guidance; no application data migration is
   required.
