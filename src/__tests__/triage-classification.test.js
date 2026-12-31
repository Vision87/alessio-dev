const {
  selectCandidates, metadataForCommits, labelDecision, inspectCandidate,
} = require('../../scripts/triage-classification.cjs')

const head = 'a'.repeat(40)
const pull = (overrides = {}) => ({
  number: 30, state: 'open', draft: false, user: { login: 'dependabot[bot]' },
  base: { ref: 'main' }, head: { sha: head }, labels: [], commits: 1, ...overrides,
})
const commit = (type = 'semver-major') => ({
  sha: head, author: { login: 'dependabot[bot]' },
  commit: {
    verification: { verified: true },
    message: `chore: update dependency\n\n---\nupdated-dependencies:\n- dependency-name: "@types/node"\n  update-type: version-update:${type}\n...\n`,
  },
})

describe('dependency classification', () => {
  test.each(['semver-major', 'semver-minor', 'semver-patch'])('accepts verified %s metadata', (type) => {
    expect(metadataForCommits([commit(type)])[0].type).toBe(`version-update:${type}`)
  })

  test('fails closed for missing, unknown, unsigned and grouped metadata', () => {
    expect(() => metadataForCommits([commit('unknown')])).toThrow('unknown')
    const unsigned = commit()
    unsigned.commit.verification.verified = false
    expect(() => metadataForCommits([unsigned])).toThrow('not verified')
    const missing = commit()
    missing.commit.message = 'no metadata'
    expect(() => metadataForCommits([missing])).toThrow('unavailable')
    const grouped = commit()
    grouped.commit.message = grouped.commit.message.replace('updated-dependencies:', 'dependency-group: tooling\nupdated-dependencies:')
    expect(() => metadataForCommits([grouped])).toThrow('Grouped major')
  })

  test('derives an omitted update type only from signed version information', () => {
    const item = commit()
    item.commit.message = 'Bumps dependency from 1.2.3 to 2.0.0.\n\n---\nupdated-dependencies:\n- dependency-name: dependency\n...\n'
    expect(metadataForCommits([item])[0].type).toBe('version-update:semver-major')
    item.commit.message = item.commit.message.replace('2.0.0', '2-invalid!')
    expect(() => metadataForCommits([item])).toThrow('unknown')
  })

  test('supports grouped non-major updates with signed version links', () => {
    const item = commit()
    item.commit.message = [
      'Updates `one` from 1.0.0 to 1.1.0',
      'Updates `two` from 2.0.0 to 2.0.1',
      '',
      '---',
      'dependency-group: tooling',
      'updated-dependencies:',
      '- dependency-name: one',
      '- dependency-name: two',
      '...',
      '',
    ].join('\n')
    expect(metadataForCommits([item]).map((entry) => entry.type))
      .toEqual(['version-update:semver-minor', 'version-update:semver-patch'])
  })

  test('selects unlabelled candidates fairly and targets the triggering head', () => {
    const other = pull({ number: 31, head: { sha: 'b'.repeat(40) } })
    const optedOut = pull({ number: 32, labels: [{ name: 'no-auto-merge' }] })
    const pages = [[pull(), other, optedOut]]
    expect(selectCandidates(pages, { base: 'main', sha: head })).toEqual([{ pr: 30, head }])
    expect(selectCandidates(pages, { base: 'main', slot: 1, limit: 1 })).toEqual([{ pr: 31, head: 'b'.repeat(40) }])
    expect(() => selectCandidates([{}], { base: 'main' })).toThrow('Incomplete pull request listing')
  })

  test('does not re-add a removed label or override an opt-out', () => {
    expect(labelDecision(pull(), head, [[]])).toBe('label')
    const removed = { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    expect(labelDecision(pull(), head, [[removed]])).toBe('needs-fresh-evidence')
    const labelled = pull({ labels: [{ name: 'auto-merge' }] })
    const relabel = { id: 2, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    expect(labelDecision(labelled, head, [[removed, relabel]])).toBe('needs-fresh-evidence')
    relabel.actor.type = 'User'
    expect(labelDecision(labelled, head, [[removed, relabel]])).toBe('already-labelled')
    expect(labelDecision(pull({ labels: [{ name: 'no-auto-merge' }] }), head, [[]])).toBe('ineligible')
    expect(labelDecision(pull({ labels: [{ name: 'auto-merge' }] }), head, [[]])).toBe('already-labelled')
    expect(labelDecision(pull(), head, [[{ event: 'unlabeled' }]])).toBe('waiting')
    expect(labelDecision(pull(), 'b'.repeat(40), [[]])).toBe('waiting')
  })

  test('repeated recovery and concurrent opt-outs cannot silently restore a removed label', () => {
    const removed = [[{ id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }]]
    for (let attempt = 0; attempt < 3; attempt++) {
      expect(labelDecision(pull(), head, removed)).toBe('needs-fresh-evidence')
    }
    expect(labelDecision(pull(), head, [[]])).toBe('label')
    expect(labelDecision(pull({ labels: [{ name: 'no-auto-merge' }] }), head, [[]])).toBe('ineligible')
    expect(labelDecision(pull({ labels: [{ name: 'auto-merge' }, { name: 'no-auto-merge' }] }), head, [[]])).toBe('ineligible')
  })

  test('allows a verified fresh Dependabot head after an automated failure, but not a human opt-out', () => {
    const removal = { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    const update = {
      id: 2, event: 'head_ref_force_pushed', commit_id: head,
      actor: { type: 'Bot', login: 'dependabot[bot]' }, created_at: '2026-01-01T00:02:00Z',
    }
    const failure = { removalId: 1, head: 'b'.repeat(40), createdAt: '2026-01-01T00:01:00Z' }
    expect(labelDecision(pull(), head, [[removal, update]], { failure })).toBe('label')
    expect(labelDecision(pull(), head, [[removal, update]], { failure: { ...failure, head } })).toBe('ineligible')
    expect(labelDecision(pull(), head, [[removal, update]], { failure: { ...failure, removalId: 9 } })).toBe('ineligible')
    expect(labelDecision(pull(), head, [[{ ...removal, actor: { type: 'User' } }, update]], { failure })).toBe('ineligible')
    expect(labelDecision(pull({ labels: [{ name: 'auto-merge' }] }), head, [[removal]], { attestedRemovalId: 1 }))
      .toBe('already-labelled')
  })

  test('human removal stays an opt-out until a human re-adds the label', () => {
    const humanRemoval = { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'User' } }
    const botLabel = { id: 2, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    const botRemoval = { id: 3, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    const candidate = pull({ labels: [{ name: 'auto-merge' }] })
    expect(labelDecision(candidate, head, [[humanRemoval, botLabel, botRemoval]], { attestedRemovalId: 3 }))
      .toBe('ineligible')
    const humanLabel = { id: 4, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'User' } }
    expect(labelDecision(candidate, head, [[humanRemoval, botLabel, botRemoval, humanLabel]]))
      .toBe('already-labelled')
  })

  test('reclassifies an updated failed candidate only with matching failed-head evidence', () => {
    const removal = { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } }
    const update = {
      id: 2, event: 'head_ref_force_pushed', commit_id: head,
      actor: { type: 'Bot', login: 'dependabot[bot]' }, created_at: '2026-01-01T00:02:00Z',
    }
    const api = ([path]) => {
      if (path.includes('/pulls/30/commits?')) return [[commit()]]
      if (path.includes('/issues/30/events?')) return [[removal, update]]
      return pull()
    }
    const args = { repository: 'owner/repo', pr: 30, head, base: 'main' }
    expect(inspectCandidate(args, api, () => ({ state: 'waiting' })).state).toBe('waiting')
    const failure = { state: 'eligible', removalId: 1, head: 'b'.repeat(40), createdAt: '2026-01-01T00:01:00Z' }
    expect(inspectCandidate(args, api, () => failure)).toMatchObject({ state: 'eligible', decision: 'label', removalId: 1 })
    expect(inspectCandidate(args, api, () => ({ ...failure, head })).state).toBe('ineligible')
  })

  test('binds metadata and history to the current complete commit listing', () => {
    const candidate = pull()
    const commits = [commit()]
    const api = ([path]) => {
      if (path.includes('/pulls/30/commits?')) return [commits]
      if (path.includes('/issues/30/events?')) return [[]]
      return candidate
    }
    expect(inspectCandidate({ repository: 'owner/repo', pr: 30, head, base: 'main' }, api).state).toBe('eligible')
    candidate.head.sha = 'b'.repeat(40)
    expect(inspectCandidate({ repository: 'owner/repo', pr: 30, head, base: 'main' }, api).state).toBe('waiting')
    candidate.head.sha = head
    candidate.commits = 2
    expect(inspectCandidate({ repository: 'owner/repo', pr: 30, head, base: 'main' }, api).state).toBe('waiting')
  })

  test('a candidate with inaccessible history does not prevent another being evaluated', () => {
    const api = ([path]) => {
      if (path.includes('/30/')) throw new Error('unavailable')
      if (path.includes('/pulls/31/commits?')) return [[commit()]]
      if (path.includes('/issues/31/events?')) return [[]]
      return pull({ number: 31 })
    }
    expect(inspectCandidate({ repository: 'owner/repo', pr: 30, head, base: 'main' }, api).state).toBe('waiting')
    expect(inspectCandidate({ repository: 'owner/repo', pr: 31, head, base: 'main' }, api).state).toBe('eligible')
  })
})
