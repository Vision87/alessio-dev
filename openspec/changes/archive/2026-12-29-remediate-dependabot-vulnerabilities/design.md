# Design

## Context

See `proposal.md` for the motivation. The current open Dependabot alerts are
development-only and originate in Jest's transitive `glob`/`minimatch` graph.
The published Jest version in use is already the latest available, so a normal
direct dependency upgrade does not remove the vulnerable ranges.

## Goals / Non-Goals

**Goals:**

- Force patched transitive versions only at the Jest dependency boundaries
  that currently resolve the vulnerable packages.
- Keep unrelated consumers, including the static test server, on their
  existing compatible dependency ranges.
- Make the lockfile reproducible and prove that the open GitHub alerts are
  resolved.

**Non-Goals:**

- Changing production dependencies or application runtime behavior.
- Replacing Jest or changing the test framework.
- Dismissing Dependabot alerts without remediation.
- Broadly overriding every installed `glob` or `minimatch` version.

## Decisions

### Use scoped npm overrides

Add npm `overrides` entries targeted to the Jest packages that introduce
`glob@13` and its vulnerable `minimatch` dependency. The implementation should
use package-specific selectors rather than a global override, so
`serve-handler` and any other consumer retain their compatible ranges.

The exact selector form must be confirmed by the generated dependency tree:
the resulting lockfile must contain patched `glob >=14.0.6` and
`minimatch >=11.0.8` for the affected Jest paths, with no vulnerable
Dependabot path remaining.

### Treat the lockfile as the source of truth

Regenerate `package-lock.json` with npm after adding the overrides. Do not
hand-edit nested lockfile entries. Review `npm ls` and `npm explain` output to
confirm the override applies to every affected path and does not create
invalid peer or engine constraints.

### Validate security and compatibility separately

The acceptance checks should distinguish production security from development
tooling:

- `npm audit --omit=dev` must remain clean.
- GitHub Dependabot must report no open alerts for this dependency graph.
- Full development `npm audit` output must be reviewed; any upstream advisory
  that cannot be removed without an unavailable Jest release must be recorded
  rather than hidden.
- Jest, lint, build, and the existing Preview E2E checks must pass.

## Risks / Trade-offs

- **Out-of-range transitive override** → Run the full test/build suite and
  inspect the resolved tree before accepting the lockfile.
- **Jest behavior changes with newer glob APIs** → Keep the override scoped to
  Jest and verify Jest discovery, snapshots, and CI execution.
- **Future Jest updates may make the override obsolete** → Keep the override
  narrowly documented and remove it when Jest publishes patched dependency
  ranges.
- **Development-only advisory noise may remain in `npm audit`** → Report
  residual upstream advisories explicitly and use GitHub's open-alert state as
  the remediation criterion.
