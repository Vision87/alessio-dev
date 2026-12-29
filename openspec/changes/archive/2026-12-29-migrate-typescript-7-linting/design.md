# Design

## Context

The current lint command composes `eslint-config-next`'s core-web-vitals and
TypeScript presets. That preset brings in `typescript-eslint`, whose released
versions reject TypeScript 7 and declare a peer range ending below 6.1.0.
Next.js remains responsible for the application build, while linting can be
decoupled from the Next.js preset as long as the repository retains equivalent
JavaScript, TypeScript, React, and accessibility checks that are supported by
the selected tool.

## Goals / Non-Goals

**Goals:**

- Make `npm run lint` execute successfully with TypeScript 7 installed.
- Preserve type-aware or TypeScript-aware diagnostics where the replacement
  tool supports them, and preserve React/JSX and common correctness checks.
- Keep linting deterministic in local development and GitHub Actions.
- Keep the existing script name and avoid changing application runtime code.

**Non-Goals:**

- Reimplement every rule supplied by `eslint-config-next`.
- Change Next.js, React, or application behavior solely to satisfy a linter.
- Suppress peer-dependency errors or make CI depend on
  `--legacy-peer-deps`.

## Decisions

1. **Use a TypeScript 7-compatible linter rather than force the existing
   ESLint stack.**

   The migration selects Oxlint plus `oxlint-tsgolint`, which explicitly
   targets TypeScript 7 and provides syntax, React, JSX accessibility, Next.js,
   Jest, and type-aware checks. Keeping `typescript-eslint` under an
   unsupported compiler is rejected because it fails at startup.

2. **Preserve `npm run lint` as the stable interface.**

   The package script remains the single entry point used by developers and
   `triage-merge.yml`. Tool-specific commands are hidden behind that script,
   so CI policy does not need to know which linter is selected.

3. **Treat rule parity as an explicit migration concern.**

   Existing ESLint configuration will be mapped to supported replacement
   rules, with unsupported Next.js-specific rules documented rather than
   silently assumed equivalent. The migration will avoid broad disables and
   will add focused configuration only for generated files and existing
   project exclusions.

4. **Regenerate the lockfile with standard npm resolution.**

   The final dependency graph must pass `npm ci` without peer overrides and
   retain the corrected SWC helper entries. The generated lockfile, not manual
   entry edits, is the source of truth. Because TypeScript 7 no longer exposes
   the JavaScript compiler API expected by the current Next.js build checks,
   `@typescript/native-preview` will let Next.js skip its legacy compiler API
   probe while the build script runs the TypeScript 7 compiler explicitly.

## Risks / Trade-offs

- [Rule coverage changes] → Compare the old and new lint configurations and
  document rules that have no direct replacement; keep all supported
  correctness checks enabled.
- [New linter has incomplete TypeScript 7 support] → Run lint, tests, build,
  and a clean `npm ci` using the exact versions committed before enabling the
  Dependabot update.
- [CI and local output diverge] → Keep one package script and invoke it from
  the merge workflow without special flags.
- [Migration exposes pre-existing lint failures] → Separate baseline failures
  from TypeScript 7/tooling failures and fix only issues introduced or required
  by the migration.

## Migration Plan

1. Evaluate the TypeScript 7-compatible linter against the repository and map
   the current ESLint configuration.
2. Update dependencies and lint configuration, then regenerate
   `package-lock.json`.
3. Validate `npm ci`, `npm run lint`, `npm test`, and `npm run build` on the
   migration branch.
4. Close the obsolete TypeScript Dependabot branch; future Dependabot runs can
   create a fresh update from the migrated baseline.
5. Roll back by restoring the prior lint configuration and TypeScript 5
   dependency if the replacement cannot meet the acceptance checks.
