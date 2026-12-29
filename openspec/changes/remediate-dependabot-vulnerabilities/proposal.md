# Proposal

## Why

GitHub reports three open development-scope Dependabot alerts in the Jest
dependency tree: vulnerable `glob` and `minimatch` versions. No production
dependency vulnerabilities are currently reported, but the development
dependency graph should be remediated rather than leaving known alerts open.

## What Changes

- Add narrowly scoped npm overrides for patched `glob` and `minimatch`
  transitive versions used by the Jest toolchain.
- Regenerate `package-lock.json` from the updated dependency constraints.
- Verify the override compatibility with Jest, unit tests, lint, build, and
  dependency audits.
- Preserve the existing runtime dependency graph and application behavior.

## Capabilities

### New Capabilities

None. This is a dependency-security and tooling change with no new
user-facing capability.

### Modified Capabilities

None. Existing application requirements are unchanged.

## Impact

- **Dependencies:** `package.json` and `package-lock.json`
- **Validation:** npm audit, Jest, lint, and production build
- **Runtime:** No production dependencies or application routes are intended
  to change.
