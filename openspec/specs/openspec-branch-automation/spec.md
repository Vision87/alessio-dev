# openspec-branch-automation Specification

## Purpose

Keeps OpenSpec proposal planning isolated in predictable Git branches so
changes can be reviewed independently and unrelated working-tree state is not
silently mixed into new planning work.

## Requirements

### Requirement: Proposal workflow creates a dedicated branch

The `/opsx-propose` workflow SHALL create and switch to
`spec/<change-name>` from `main` before creating the OpenSpec change directory
or any planning artifact.

#### Scenario: New proposal starts from main

- **WHEN** `/opsx-propose` is invoked with a validated kebab-case change name
  and the target branch does not exist
- **THEN** the workflow creates and switches to `spec/<change-name>` based on
  `main` before running the OpenSpec change-creation command

### Requirement: Compatible local changes are preserved

The proposal workflow SHALL preserve compatible uncommitted working-tree
changes when Git can perform the branch switch without conflict.

#### Scenario: Dirty checkout switches safely

- **WHEN** the current checkout has uncommitted changes that do not conflict
  with switching to `main`
- **THEN** the workflow creates the proposal branch and leaves those changes
  in the working tree

### Requirement: Branch errors stop proposal creation

The proposal workflow SHALL stop before creating OpenSpec artifacts when branch
creation or switching fails.

#### Scenario: Conflicting local changes

- **WHEN** uncommitted changes would be overwritten or conflict while creating
  the proposal branch
- **THEN** the workflow reports the Git error and does not create planning
  artifacts

#### Scenario: Existing target branch

- **WHEN** `spec/<change-name>` already exists
- **THEN** the workflow reports the duplicate branch error and does not reuse,
  overwrite, or switch to that branch

### Requirement: Direct CLI behavior remains unchanged

The branch automation SHALL apply only to `/opsx-propose` and SHALL NOT alter
direct `openspec new change` behavior.

#### Scenario: Direct change creation

- **WHEN** a user runs `openspec new change` directly
- **THEN** OpenSpec follows its existing behavior without requiring or creating
  a proposal branch
