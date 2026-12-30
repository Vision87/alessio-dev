const { selectCandidates } = require('../../scripts/triage-retry.cjs')

const pull = (number, overrides = {}) => ({
  number, state: 'open', draft: false, base: { ref: 'main' },
  head: { sha: `sha-${number}` }, user: { login: 'dependabot[bot]' },
  labels: [{ name: 'auto-merge' }], ...overrides,
})

describe('triage recovery selection', () => {
  test('fairly rotates a bounded sweep across all waiting candidates', () => {
    const pages = [[pull(1), pull(2), pull(3), pull(4), pull(5)]]
    const first = selectCandidates(pages, { base: 'main', slot: 0 })
    const second = selectCandidates(pages, { base: 'main', slot: 1 })
    expect(first).toHaveLength(3)
    expect(new Set([...first, ...second])).toEqual(new Set([1, 2, 3, 4, 5]))
  })

  test('targets the current candidate before considering others', () => {
    const pages = [[pull(1), pull(2), pull(3)]]
    expect(selectCandidates(pages, { base: 'main', sha: 'sha-3', slot: 0 })[0]).toBe(3)
    expect(selectCandidates(pages, { base: 'main', sha: 'stale-sha', slot: 0 })).toEqual([])
  })

  test('excludes opt-outs, drafts, human PRs, and explicitly skipped candidates', () => {
    const pages = [[
      pull(1),
      pull(2, { labels: [{ name: 'auto-merge' }, { name: 'no-auto-merge' }] }),
      pull(3, { draft: true }),
      pull(4, { user: { login: 'human' } }),
      pull(5),
    ]]
    expect(selectCandidates(pages, { base: 'main', skip: '1', slot: 0 })).toEqual([5])
  })

  test('does not process unrelated checks or incomplete listings', () => {
    expect(selectCandidates([[pull(1)]], { base: 'main', target: '2', slot: 0 })).toEqual([])
    expect(() => selectCandidates([{}], { base: 'main', slot: 0 })).toThrow('Incomplete pull request listing')
  })
})
