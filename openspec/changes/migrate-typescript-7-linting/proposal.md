# Proposal

## Why

Dependabot's TypeScript 7 update cannot pass the current lint step because the
Next.js ESLint integration and `typescript-eslint` explicitly support
TypeScript versions below 6.1.0. The project needs a supported linting
toolchain before it can adopt TypeScript 7 without disabling validation or
accepting broken peer dependencies.

## What Changes

- Replace the TypeScript-aware lint integration that rejects TypeScript 7 with
  a TypeScript 7-compatible linting toolchain.
- Update lint configuration and package dependencies while preserving the
  existing `npm run lint` entry point and JavaScript/React/Next.js rule coverage
  where supported.
- Regenerate `package-lock.json` from the final dependency graph and ensure
  clean npm installs do not report missing or conflicting required entries.
- Update the merge workflow's validation assumptions so TypeScript 7 branches
  are checked with the supported lint command.
- Validate TypeScript 7 with lint, tests, and production build before enabling
  automatic dependency merging for the update.

## Capabilities

### New Capabilities

<!-- This is a tooling-only change; no runtime capability is introduced. -->

### Modified Capabilities

<!-- No existing OpenSpec capabilities are defined. -->

## Impact

- `package.json` and `package-lock.json` dependency and script configuration.
- `eslint.config.mjs` and any supporting lint configuration.
- `.github/workflows/triage-merge.yml` validation behavior.
- Developer and CI lint output, including any rules not supported by the
  replacement toolchain.
