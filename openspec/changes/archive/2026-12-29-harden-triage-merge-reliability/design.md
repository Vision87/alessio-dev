# Design

## Context

See `proposal.md` for the motivation and scope. The current workflows split
candidate classification from rebasing and validation, but the merge workflow
only rebases Git history; it does not regenerate a Dependabot lockfile that is
inconsistent with the rebased manifest. Its fixed concurrency group also
receives several event types, so queue advancement must remain idempotent when
events overlap.

## Goals / Non-Goals

**Goals:**

- Make a candidate's pushed branch the single source of truth for the
  lockfile repair and validation result.
- Preserve the separation between untrusted candidate checkout and privileged
  branch/API writes.
- Keep major npm upgrades out of automatic merging while retaining the current
  safe classification gates for smaller updates.
- Make failure reporting a successful handling path while still exposing
  actionable error annotations.
- Make queue retries explicit and safe under duplicate workflow triggers.

**Non-Goals:**

- Changing application dependencies or runtime behavior.
- Replacing Dependabot or introducing an external queue service.
- Automatically approving or merging major npm upgrades.
- Making failed candidate validation green in the pull request's own checks.

## Decisions

### Normalize the lockfile in the privileged rebase job

After rebasing and before publishing the candidate head, run the repository's
package-manager lockfile-only installation with scripts disabled. Compare the
working tree and allow only the expected lockfile path to change. If it
changes, create a bot-authored lockfile repair commit and push it with the
same force-with-lease protection used for rebases. This is preferred over
repairing only in the read-only check job because a lockfile generated only on
the runner would not be part of the commit that is eventually merged.

If publishing is denied, use the existing Dependabot rebase fallback and stop
the current run. Do not validate or merge a branch whose committed lockfile
could not be repaired.

### Keep npm policy conservative at the label boundary

Classify semver-major npm updates as manual-review pull requests. This avoids
using the guarded merge path as a substitute for compatibility review. Keep
patch and minor npm updates subject to the existing complete-file and
Dependabot-authorship checks; GitHub Actions updates continue through the same
workflow only when their changed files satisfy the supported-path rules.

### Treat failure reporting as a handled outcome

The report job will retain the current label removal, pull-request comment,
run URL, and `::error::` annotation, but will not deliberately exit non-zero
after those operations succeed. Any failed GitHub API operation remains a
real job failure so reporting problems are not hidden.

### Use idempotent queue advancement

Retain a single concurrency group with `cancel-in-progress: false`, and make
every terminal path explicit: successful merge, candidate changed, candidate
invalidated, or no candidate. Paths that can leave another eligible pull
request waiting dispatch a new run against the default branch. Re-check the
candidate label, head SHA, and base SHA immediately before merge, and use the
validated head as the merge guard.

### Validate workflow behavior without executing merges

Add shell-level or static workflow checks for candidate classification,
lockfile-only repair boundaries, report outcomes, and exact-head rechecks.
Use dry-run dispatch or local command validation where repository tooling
supports it; tests must not grant write credentials to candidate code.

## Risks / Trade-offs

- **[Risk] Lockfile-only installation can produce a large or unexpected diff.**
  -> Reject any changed path other than the configured lockfile and report the
  candidate for manual repair.
- **[Risk] A bot-authored repair commit changes the Dependabot branch history.**
  -> Use force-with-lease, record the resulting SHA, and validate that exact
  SHA before merging.
- **[Risk] Successful report jobs may make a failed candidate look green.**
  -> Keep the pull-request comment, run URL, and error annotation; the
  candidate's own checks remain visible and `auto-merge` is removed.
- **[Risk] Duplicate dispatches can consume runner time.**
  -> Serialize the queue, select one oldest eligible candidate, and make
  rechecks and follow-up dispatches idempotent.

## Migration Plan

1. Update the label and merge workflows on a proposal branch.
2. Validate the workflow files and exercise dry-run behavior with a stale
   lockfile candidate.
3. Merge the workflow change and manually observe one patch/minor Dependabot
   update before enabling broader automatic processing.
4. Roll back by reverting the workflow changes; candidate branches retain
   their existing labels and can be handled manually.
