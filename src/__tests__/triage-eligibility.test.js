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
    workflow_run: { id: 20, repository_id: repositoryId, head_sha: kind === 'eligible' ? head : baseSha },
  }
  const run = {
    id: 20, repository: { id: repositoryId }, workflow_id: workflowId,
    path: `.github/workflows/${file}`, status: 'completed',
    event: kind === 'eligible' ? 'pull_request_target' : 'workflow_dispatch',
    head_branch: 'main', head_sha: artifact.workflow_run.head_sha,
    display_title: `triage-classification/7/${proofHead}/${baseSha}`,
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
  const proof = {
    repository: 'owner/repo', pr: 7, source: first, base: baseSha, head: proofHead,
    normalizations: mixed ? [{ sha: first, parent: baseSha }] : [],
  }
  function api([path]) {
    if (path.endsWith('/pulls/7')) return pull
    if (path.includes('/pulls/7/commits?')) return [commits]
    if (path.includes('/pulls/7/files?')) return [files]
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
    expect(discoverEligibility(args, fixture().api).state).toBe('eligible')
  })

  test.each([
    ['expired evidence', (data) => { data.artifact.expired = true }],
    ['wrong workflow', (data) => { data.run.workflow_id = 999 }],
    ['wrong triggering event', (data) => { data.run.event = 'pull_request' }],
    ['forged run title', (data) => { data.run.display_title = `triage-classification/8/${head}/${baseSha}` }],
    ['stale head', (data) => { data.pull.head.sha = first }],
  ])('does not accept %s', (_, mutate) => {
    const data = fixture()
    mutate(data)
    expect(discoverEligibility(args, data.api).state).not.toBe('eligible')
  })

  test('rejects unsupported files and opt-outs', () => {
    const unsupported = fixture()
    unsupported.files[0].filename = 'src/index.ts'
    expect(discoverEligibility(args, unsupported.api).state).toBe('ineligible')

    const optedOut = fixture()
    optedOut.pull.labels.push({ name: 'no-auto-merge' })
    expect(discoverEligibility(args, optedOut.api).state).toBe('ineligible')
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
