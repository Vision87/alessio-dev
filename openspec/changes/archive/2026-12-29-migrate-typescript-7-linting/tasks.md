# Tasks

## 1. Select and configure the replacement linter

- [x] 1.1 Evaluate TypeScript 7-compatible linter candidates against the repository and record the selected tool based on successful installation and lint execution
- [x] 1.2 Replace the unsupported `eslint-config-next` TypeScript integration and update `package.json` while preserving `npm run lint`; verify dependency resolution succeeds without `--legacy-peer-deps`
- [x] 1.3 Map supported React, JSX, accessibility, and correctness rules into the new configuration and verify generated files remain excluded

## 2. Regenerate and validate dependencies

- [x] 2.1 Regenerate `package-lock.json` from the final manifest and verify `npm ci` completes without missing lockfile entries, peer-conflict overrides, or stale SWC helper entries
- [x] 2.2 Validate `npm run lint` with TypeScript 7 and verify the replacement linter reports no migration-blocking startup error
- [x] 2.3 Run `npm test -- --runInBand` and verify the existing focused test suite remains usable
- [x] 2.4 Run `npm run build` and verify the TypeScript 7 compiler and Next.js production build complete

## 3. Integrate CI and dependency automation

- [x] 3.1 Update `triage-merge.yml` only where required by the replacement lint command and verify its validation sequence still runs install, lint, test, and build
- [x] 3.2 Close the obsolete TypeScript Dependabot update and verify future updates can be generated from the migrated baseline
- [x] 3.3 Review the final diff for unsupported peer overrides and verify the migration does not enable automatic merging before all validation checks are green
