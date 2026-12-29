# preview-deployment-validation Specification

## Purpose

Validates the actual Vercel Preview artifact with browser-level smoke and
visual checks before the pull request can be merged.

## Requirements

### Requirement: Successful preview deployments receive browser validation

The repository SHALL run Playwright validation against the URL of a
successful Vercel Preview deployment associated with a pull request, and the
validation SHALL be reported as a required pull-request check.

#### Scenario: Preview deployment succeeds

- **WHEN** Vercel reports a successful Preview deployment for a pull request
- **THEN** the workflow runs Playwright against that deployment URL and
  publishes the result as the preview validation check

#### Scenario: Preview deployment is not successful

- **WHEN** a Vercel deployment is failed, canceled, or not a Preview
  deployment
- **THEN** the workflow does not claim that preview validation passed and
  reports the deployment state without testing an invalid target

#### Scenario: Browser validation fails

- **WHEN** a Playwright smoke or visual assertion fails
- **THEN** the required preview validation check fails, retains diagnostic
  screenshots or traces as workflow artifacts, and prevents merge until a
  later successful preview validation passes

### Requirement: Browser coverage protects localized responsive pages

The Playwright suite SHALL verify the publicly supported English, Italian, and
Japanese localized routes at desktop and mobile viewports, including page
rendering, locale navigation, primary navigation targets, and stable visual
snapshots of the portfolio experience.

#### Scenario: Localized route renders

- **WHEN** the suite visits each supported locale at its localized root path
- **THEN** the page loads successfully, exposes the expected locale metadata,
  and renders the primary portfolio content

#### Scenario: Locale navigation works

- **WHEN** a user selects another supported locale from the page navigation
- **THEN** the browser reaches that locale's root path and the document
  language reflects the selected locale

#### Scenario: Responsive visual baseline matches

- **WHEN** the suite captures the agreed desktop and mobile screenshots after
  the page is stable
- **THEN** each screenshot matches its committed Playwright baseline within
  the configured comparison policy
