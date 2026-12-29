# Tasks

## 1. Dependency remediation

- [x] 1.1 Add package-specific npm overrides for the Jest transitive
  `glob`/`minimatch` paths and verify the intended patched versions resolve
  with `npm ls` and `npm explain`
- [x] 1.2 Regenerate `package-lock.json` through npm and verify a clean
  `npm ci` reproduces the overridden dependency tree

## 2. Compatibility validation

- [ ] 2.1 Run the production-scope audit and verify `npm audit --omit=dev`
  reports zero vulnerabilities
- [ ] 2.2 Run Jest, lint, build, and the existing Playwright checks and verify
  they pass with the overridden dependency graph
- [ ] 2.3 Review full development audit output and verify the three targeted
  GitHub Dependabot alerts are resolved without silently dismissing unrelated
  upstream advisories

> Validation notes: Jest, lint, and the production build pass; Playwright
> discovery passes and the suite plus platform baselines are configured, but
> this macOS 13 host has no compatible Chromium browser for local execution.
> The production audit findings match a clean baseline checkout, and the
> targeted GitHub alert state still requires remote evaluation.
