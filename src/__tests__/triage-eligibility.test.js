const { discoverEligibility } = require('../../scripts/triage-eligibility.cjs')

const head = 'a'.repeat(40)
const baseSha = 'b'.repeat(40)
const first = 'c'.repeat(40)
const repositoryId = 123
const args = {
  repository: 'owner/repo', pr: 7, base: 'main', head, mode: 'merge', currentRun: '99',
}

function fixture({ kind = 'eligible', mixed = false, proofHead = head } = {}) {
  const commits = mixed
    ? [{ sha: first, author: { login: 'github-actions[bot]' } }, { sha: head, author: { login: 'dependabot[bot]' } }]
    : [{ sha: head, author: { login: 'dependabot[bot]' } }]
  const file = kind === 'eligible' ? 'triage-label.yml' : 'triage-merge.yml'
  const workflowId = kind === 'eligible' ? 10 : 11
  const artifact = {
    id: 21,
    name: `triage-${kind}-7-${proofHead}`,
    expired: false,
    workflow_run: { id: 20, repository_id: repositoryId, head_sha: baseSha },
  }
  const run = {
    id: 20, repository: { id: repositoryId }, workflow_id: workflowId,
    path: `.github/workflows/${file}`, status: 'completed',
    event: kind === 'eligible' ? 'workflow_run' : 'workflow_dispatch',
    head_branch: 'main', head_sha: artifact.workflow_run.head_sha,
  }
  const pull = {
    state: 'open', draft: false, user: { login: 'dependabot[bot]' },
    base: { ref: 'main', sha: baseSha, repo: { id: repositoryId } },
    head: { sha: head }, labels: [{ name: 'auto-merge' }],
    commits: commits.length, changed_files: 1,
  }
  const files = [{ filename: 'package-lock.json' }]
  const detail = {
    sha: first, parents: [{ sha: baseSha }],
    files: [{ filename: 'package-lock.json', status: 'modified' }],
  }
  const proof = kind === 'eligible'
    ? { repository: 'owner/repo', pr: 7, source: [head], base: baseSha, head: proofHead, updates: [{ type: 'version-update:semver-major' }], removalId: null }
    : {
      repository: 'owner/repo', pr: 7, source: first, base: baseSha, head: proofHead,
      normalizations: mixed ? [{ sha: first, parent: baseSha }] : [], removalId: null,
    }
  function api([path]) {
    if (path.endsWith('/pulls/7')) return pull
    if (path.includes('/pulls/7/commits?')) return [commits]
    if (path.includes('/pulls/7/files?')) return [files]
    if (path.includes('/issues/7/events?')) return [[]]
    if (path.includes(`/commits/${first}?`)) return detail
    if (path.includes('/actions/artifacts?')) {
      return [{ artifacts: path.includes(encodeURIComponent(artifact.name)) ? [artifact] : [] }]
    }
    if (path.endsWith(`/actions/workflows/${file}`)) return { id: workflowId }
    if (path.endsWith('/actions/workflows/triage-label.yml')) return { id: 10 }
    if (path.endsWith('/actions/workflows/triage-merge.yml')) return { id: 11 }
    if (path.endsWith('/actions/runs/20')) return run
    if (path.includes('/compare/')) return { status: 'identical', merge_base_commit: { sha: baseSha } }
    if (path.includes('/contents/')) return { sha: 'trusted-blob' }
    throw new Error(`Unexpected API request: ${path}`)
  }
  return { api, artifact, run, pull, commits, files, detail, proof, loadProof: () => proof }
}

describe('triage candidate eligibility', () => {
  test('accepts classification evidence from the trusted label workflow', () => {
    const data = fixture()
    expect(discoverEligibility(args, data.api, data.loadProof).state).toBe('eligible')
  })

  test.each([
    ['expired evidence', (data) => { data.artifact.expired = true }],
    ['wrong workflow', (data) => { data.run.workflow_id = 999 }],
    ['wrong triggering event', (data) => { data.run.event = 'pull_request' }],
    ['forged pull request evidence', (data) => { data.proof.pr = 8 }],
    ['forged source commit', (data) => { data.proof.source = [first] }],
    ['mismatched proof head', (data) => { data.proof.head = first }],
    ['untrusted workflow branch', (data) => { data.run.head_branch = 'other' }],
    ['untrusted repository', (data) => { data.run.repository.id = 456 }],
    ['stale head', (data) => { data.pull.head.sha = first }],
  ])('does not accept %s', (_, mutate) => {
    const data = fixture()
    mutate(data)
    expect(discoverEligibility(args, data.api, data.loadProof).state).not.toBe('eligible')
  })

  test('rejects unsupported files and opt-outs', () => {
    const unsupported = fixture()
    unsupported.files[0].filename = 'src/index.ts'
    expect(discoverEligibility(args, unsupported.api).state).toBe('ineligible')

    const optedOut = fixture()
    optedOut.pull.labels.push({ name: 'no-auto-merge' })
    expect(discoverEligibility(args, optedOut.api).state).toBe('ineligible')
  })

  test('does not merge an automatically restored label after a removal', () => {
    const data = fixture()
    const api = (args) => {
      if (args[0].includes('/issues/7/events?')) return [[
        { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
        { id: 2, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
      ]]
      return data.api(args)
    }
    expect(discoverEligibility(args, api, data.loadProof).state).toBe('ineligible')
  })

  test('does not trust evidence after the trusted classification code changes', () => {
    const data = fixture()
    const api = (request) => {
      if (request[0].includes('/contents/scripts/triage-classification.cjs')) {
        return { sha: request[0].endsWith(baseSha) ? 'old-code' : 'new-code' }
      }
      if (request[0].includes('/compare/')) {
        return { status: 'ahead', merge_base_commit: { sha: baseSha } }
      }
      return data.api(request)
    }
    const newerBase = 'd'.repeat(40)
    data.pull.base.sha = newerBase
    expect(discoverEligibility(args, api, data.loadProof).state).toBe('waiting')
  })

  test('authenticates failed-head evidence against the merge workflow and removal', () => {
    const data = fixture({ kind: 'provenance' })
    data.pull.labels = []
    data.artifact.name = 'triage-failure-7-20'
    data.artifact.created_at = '2026-01-01T00:01:00Z'
    const failure = {
      repository: 'owner/repo', pr: 7, head: first, base: baseSha, run: 20, removalId: 1,
    }
    const api = (request) => {
      if (request[0].includes('/issues/7/events?')) return [[
        { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
      ]]
      if (request[0].endsWith('/actions/artifacts?per_page=100')) return [{ artifacts: [data.artifact] }]
      return data.api(request)
    }
    const failureArgs = { ...args, mode: 'failure' }
    expect(discoverEligibility(failureArgs, api, () => failure)).toMatchObject({
      state: 'eligible', head: first, removalId: 1, createdAt: data.artifact.created_at,
    })
    failure.removalId = 2
    expect(discoverEligibility(failureArgs, api, () => failure).state).toBe('waiting')
    failure.removalId = 1
    data.run.workflow_id = 999
    expect(discoverEligibility(failureArgs, api, () => failure).state).toBe('waiting')
    data.run.workflow_id = 11
    data.artifact.expired = true
    expect(discoverEligibility(failureArgs, api, () => failure).state).toBe('waiting')
  })

  test('accepts a trusted removal attestation but not one for a later removal', () => {
    const data = fixture()
    data.proof.removalId = 1
    const events = [
      { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
      { id: 2, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
    ]
    const api = (request) => request[0].includes('/issues/7/events?') ? [events] : data.api(request)
    expect(discoverEligibility(args, api, data.loadProof)).toMatchObject({ state: 'eligible', removalId: 1 })
    events.push(
      { id: 3, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
      { id: 4, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
    )
    expect(discoverEligibility(args, api, data.loadProof).state).toBe('ineligible')
  })

  test('carries a verified recovery decision through a trusted normalization', () => {
    const data = fixture({ kind: 'provenance', mixed: true })
    data.proof.removalId = 1
    const events = [
      { id: 1, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
      { id: 2, event: 'labeled', label: { name: 'auto-merge' }, actor: { type: 'Bot' } },
    ]
    const api = (request) => request[0].includes('/issues/7/events?') ? [events] : data.api(request)
    expect(discoverEligibility(args, api, data.loadProof)).toMatchObject({ state: 'eligible', removalId: 1 })
    events.push({ id: 3, event: 'unlabeled', label: { name: 'auto-merge' }, actor: { type: 'User' } })
    expect(discoverEligibility(args, api, data.loadProof).state).toBe('ineligible')
  })

  test('accepts a lockfile-only normalization with trusted triage provenance', () => {
    const data = fixture({ kind: 'provenance', mixed: true })
    expect(discoverEligibility(args, data.api, data.loadProof).state).toBe('eligible')
  })

  test('rejects normalization evidence with a mismatched parent', () => {
    const data = fixture({ kind: 'provenance', mixed: true })
    data.proof.normalizations[0].parent = head
    expect(discoverEligibility(args, data.api, data.loadProof).state).toBe('waiting')
  })

  test('rejects a mixed commit that changes more than the permitted lockfile', () => {
    const data = fixture({ kind: 'provenance', mixed: true })
    data.detail.files.push({ filename: 'package.json', status: 'modified' })
    expect(discoverEligibility(args, data.api).state).toBe('ineligible')
  })

  test('rechecks new Dependabot commits through classification before a merge', () => {
    const data = fixture({ kind: 'provenance', mixed: true, proofHead: first })
    expect(discoverEligibility({ ...args, mode: 'authorship' }, data.api, data.loadProof).state).toBe('eligible')
    expect(discoverEligibility(args, data.api, data.loadProof).state).toBe('waiting')
  })

  test('waits if API data is incomplete or inaccessible', () => {
    const incomplete = fixture()
    incomplete.pull.commits++
    expect(discoverEligibility(args, incomplete.api).state).toBe('waiting')
    expect(discoverEligibility(args, () => { throw new Error('unavailable') }).state).toBe('waiting')
  })
})
