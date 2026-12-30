const { execFileSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const classification = require('./triage-classification.cjs')

const shaPattern = /^[0-9a-f]{40}$/
const supportedPath = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json)$|^\.github\/workflows\/[^/]+\.ya?ml$/
const waiting = (reason) => ({ state: 'waiting', reason })
const ineligible = (reason) => ({ state: 'ineligible', reason })

function ghJson(args) {
  return JSON.parse(execFileSync('gh', ['api', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  }))
}

function readProof(repository, artifactId, kind = 'provenance') {
  const zip = execFileSync('gh', ['api', `repos/${repository}/actions/artifacts/${artifactId}/zip`], {
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 1024 * 1024,
  })
  const dir = mkdtempSync(join(tmpdir(), 'triage-proof-'))
  const file = join(dir, 'artifact.zip')
  try {
    writeFileSync(file, zip)
    const proofFile = kind === 'eligible' ? 'triage-classification.json'
      : kind === 'failure' ? 'triage-failure.json' : 'triage-provenance.json'
    return JSON.parse(execFileSync('unzip', ['-p', file, proofFile], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 256 * 1024,
    }))
  } finally {
    try { unlinkSync(file) } catch {}
    rmdirSync(dir)
  }
}

function discoverEligibility({ repository, pr, base, head, mode, currentRun }, api = ghJson, loadProof = readProof) {
  try {
    if (
      !/^[\w.-]+\/[\w.-]+$/.test(repository || '') ||
      !/^[1-9]\d*$/.test(String(pr)) || !shaPattern.test(head || '') ||
      !['authorship', 'merge', 'failure'].includes(mode)
    ) {
      return waiting('Invalid candidate identification')
    }
    const root = `repos/${repository}`
    const cache = new Map()
    const get = (path) => {
      if (!cache.has(path)) cache.set(path, api([path]))
      return cache.get(path)
    }
    const pages = (path) => {
      const result = api([path, '--paginate', '--slurp'])
      if (!Array.isArray(result)) throw new Error('Incomplete paginated response')
      return result
    }
    const pull = get(`${root}/pulls/${pr}`)
    if (
      pull.state !== 'open' || pull.draft !== false ||
      pull.user?.login !== 'dependabot[bot]' || pull.base?.ref !== base ||
      pull.head?.sha !== head
    ) {
      return ineligible('Pull request state, author, base, or head changed')
    }
    if (!Array.isArray(pull.labels) || !shaPattern.test(pull.base?.sha || '')) {
      return waiting('Pull request metadata is incomplete')
    }
    const labels = pull.labels.map((label) => label.name)
    if (labels.includes('no-auto-merge') || (mode === 'merge' && !labels.includes('auto-merge'))) {
      return ineligible('Pull request labels no longer permit triage')
    }
    let history
    if (mode === 'merge' || mode === 'failure') {
      history = pages(`${root}/issues/${pr}/events?per_page=100`)
      const decision = classification.labelDecision(pull, head, history)
      if (decision === 'waiting') return waiting('Pull request label history is incomplete')
      if (decision === 'ineligible') return ineligible('Pull request label history prevents triage')
      if (mode === 'failure' && decision !== 'needs-fresh-evidence') {
        return ineligible('No failed label removal requires recovery')
      }
    }
    const commitPages = pages(`${root}/pulls/${pr}/commits?per_page=100`)
    const filePages = pages(`${root}/pulls/${pr}/files?per_page=100`)
    if (commitPages.some((page) => !Array.isArray(page)) || filePages.some((page) => !Array.isArray(page))) {
      return waiting('Pull request commit or file listing is incomplete')
    }
    const commits = commitPages.flat()
    const files = filePages.flat()
    if (
      !Number.isSafeInteger(pull.commits) || !Number.isSafeInteger(pull.changed_files) ||
      !commits.length || commits.length !== pull.commits || !files.length ||
      files.length !== pull.changed_files || commits.at(-1)?.sha !== head
    ) {
      return waiting('Pull request commit or file listing is incomplete')
    }
    if (files.some((file) =>
      typeof file.filename !== 'string' || !supportedPath.test(file.filename) ||
      (file.previous_filename && !supportedPath.test(file.previous_filename)))) {
      return ineligible('Pull request changes unsupported files')
    }
    if (commits.some((commit) => !shaPattern.test(commit.sha || ''))) {
      return waiting('Pull request commit metadata is incomplete')
    }

    const nonDependabot = commits
      .map((commit, index) => ({ commit, index }))
      .filter(({ commit }) => commit.author?.login !== 'dependabot[bot]')
    const normalizationParents = new Map()
    for (const { commit } of nonDependabot) {
      const detail = get(`${root}/commits/${commit.sha}?per_page=100`)
      if (
        detail.sha !== commit.sha || detail.parents?.length !== 1 ||
        !shaPattern.test(detail.parents[0].sha || '') ||
        !Array.isArray(detail.files) || detail.files.length !== 1 ||
        detail.files[0].filename !== 'package-lock.json' ||
        detail.files[0].status !== 'modified'
      ) {
        return ineligible('An unverified commit is not a lockfile-only normalization')
      }
      normalizationParents.set(commit.sha, detail.parents[0].sha)
    }

    const repositoryId = pull.base?.repo?.id
    if (!Number.isSafeInteger(repositoryId)) return waiting('Repository identity is unavailable')
    const currentBase = pull.base.sha
    const revisionTrusted = (revision, paths) => {
      if (!shaPattern.test(revision || '')) return false
      const comparison = get(`${root}/compare/${revision}...${currentBase}`)
      if (
        !['ahead', 'identical'].includes(comparison.status) ||
        comparison.merge_base_commit?.sha !== revision
      ) return false
      return paths.every((path) => {
        const oldFile = get(`${root}/contents/${path}?ref=${revision}`)
        const currentFile = get(`${root}/contents/${path}?ref=${currentBase}`)
        return typeof oldFile.sha === 'string' && oldFile.sha === currentFile.sha
      })
    }

    if (mode === 'failure') {
      const removalId = classification.latestRemovalId(history)
      const artifactPages = pages(`${root}/actions/artifacts?per_page=100`)
      const artifacts = artifactPages.flatMap((page) => {
        if (!Array.isArray(page.artifacts)) throw new Error('Artifact listing is incomplete')
        return page.artifacts
      }).sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
      const workflowPath = '.github/workflows/triage-merge.yml'
      const workflow = get(`${root}/actions/workflows/triage-merge.yml`)
      for (const artifact of artifacts) {
        const runId = artifact.workflow_run?.id
        if (
          artifact.name !== `triage-failure-${pr}-${runId}` ||
          artifact.expired !== false || !Number.isSafeInteger(artifact.id) ||
          artifact.workflow_run?.repository_id !== repositoryId ||
          !Number.isSafeInteger(runId) || !Number.isFinite(Date.parse(artifact.created_at || ''))
        ) continue
        const run = get(`${root}/actions/runs/${runId}`)
        if (
          run.id !== runId || run.repository?.id !== repositoryId ||
          run.workflow_id !== workflow.id || run.path?.split('@')[0] !== workflowPath ||
          run.head_sha !== artifact.workflow_run.head_sha || run.status !== 'completed' ||
          run.event !== 'workflow_dispatch' || run.head_branch !== base ||
          !revisionTrusted(run.head_sha, [workflowPath, 'scripts/triage-eligibility.cjs', 'scripts/triage-classification.cjs'])
        ) continue
        let proof
        try {
          proof = loadProof(repository, artifact.id, 'failure')
        } catch {
          continue
        }
        if (
          proof?.repository === repository && proof.pr === Number(pr) &&
          proof.run === runId && proof.base === run.head_sha &&
          shaPattern.test(proof.head || '') && proof.removalId === removalId
        ) {
          return { state: 'eligible', head: proof.head, removalId, createdAt: artifact.created_at }
        }
      }
      return waiting('No trusted failed-head evidence for the last removal')
    }

    const trustedArtifact = (kind, proofHead) => {
      const name = `triage-${kind}-${pr}-${proofHead}`
      const artifactPages = pages(`${root}/actions/artifacts?per_page=100&name=${encodeURIComponent(name)}`)
      const artifacts = artifactPages.flatMap((page) => {
        if (!Array.isArray(page.artifacts)) throw new Error('Artifact listing is incomplete')
        return page.artifacts
      })
      const file = kind === 'eligible' ? 'triage-label.yml' : 'triage-merge.yml'
      const workflowPath = `.github/workflows/${file}`
      const workflow = get(`${root}/actions/workflows/${file}`)
      for (const artifact of artifacts) {
        if (
          artifact.name !== name || artifact.expired !== false ||
          !Number.isSafeInteger(artifact.id) ||
          artifact.workflow_run?.repository_id !== repositoryId ||
          !Number.isSafeInteger(artifact.workflow_run?.id)
        ) continue
        const run = get(`${root}/actions/runs/${artifact.workflow_run.id}`)
        if (
          run.id !== artifact.workflow_run.id || run.repository?.id !== repositoryId ||
          run.workflow_id !== workflow.id || run.path?.split('@')[0] !== workflowPath ||
          run.head_sha !== artifact.workflow_run.head_sha ||
          (run.status !== 'completed' && String(run.id) !== String(currentRun))
        ) continue

        let revision
        let paths
        if (kind === 'eligible') {
          if (!['workflow_run', 'push', 'schedule', 'workflow_dispatch'].includes(run.event) ||
              run.head_branch !== base) continue
          revision = run.head_sha
          paths = [workflowPath, '.github/workflows/triage-merge.yml', 'scripts/triage-eligibility.cjs', 'scripts/triage-classification.cjs']
        } else {
          if (run.event !== 'workflow_dispatch' || run.head_branch !== base) continue
          revision = run.head_sha
          paths = [workflowPath, 'scripts/triage-eligibility.cjs', 'scripts/triage-classification.cjs']
        }
        if (!revisionTrusted(revision, paths)) continue
        let proof
        try {
          proof = loadProof(repository, artifact.id, kind)
        } catch {
          continue
        }
        if (!Object.hasOwn(proof || {}, 'removalId') ||
            !(proof.removalId === null || Number.isSafeInteger(proof.removalId))) continue
        if (kind === 'eligible') {
          const sources = commits
            .filter((commit) => commit.author?.login === 'dependabot[bot]')
            .map((commit) => commit.sha)
          if (
            proof?.repository !== repository || proof.pr !== Number(pr) ||
            proof.head !== proofHead || proof.base !== revision ||
            !Array.isArray(proof.source) || !sources.length ||
            JSON.stringify(proof.source) !== JSON.stringify(sources) ||
            !Array.isArray(proof.updates) || !proof.updates.length
          ) continue
        } else {
          if (
            proof?.repository !== repository || proof.pr !== Number(pr) ||
            proof.head !== proofHead || proof.base !== revision ||
            !shaPattern.test(proof.source || '') || !Array.isArray(proof.normalizations)
          ) continue
          const proofIndex = commits.findIndex((commit) => commit.sha === proofHead)
          if (proofIndex < 0 || !nonDependabot.every(({ commit, index }) =>
            index <= proofIndex && proof.normalizations.some((entry) =>
              entry.sha === commit.sha && entry.parent === normalizationParents.get(commit.sha)))) continue
        }
        return proof
      }
      return false
    }

    if (mode === 'authorship') {
      if (!nonDependabot.length) return { state: 'eligible', reason: 'Dependabot-authored commits' }
      const lastMixed = nonDependabot.at(-1).index
      for (let index = commits.length - 1; index >= lastMixed; index--) {
        if (trustedArtifact('provenance', commits[index].sha)) {
          return { state: 'eligible', reason: 'Verified triage normalization' }
        }
      }
      return waiting('No trusted provenance covers the normalization commits')
    }

    const proof = trustedArtifact('eligible', head) || trustedArtifact('provenance', head)
    if (proof) {
      const decision = classification.labelDecision(pull, head, history, { attestedRemovalId: proof.removalId })
      if (decision === 'waiting') return waiting('Pull request label history is incomplete')
      if (decision !== 'already-labelled') return ineligible('Pull request label history prevents triage')
      return {
        state: 'eligible', reason: 'Current candidate eligibility verified',
        removalId: classification.latestRemovalId(history),
      }
    }
    return waiting('No trusted classification or normalization evidence for the current head')
  } catch {
    return waiting('Candidate eligibility or provenance could not be verified')
  }
}

if (require.main === module) {
  const result = discoverEligibility({
    repository: process.env.GH_REPO,
    pr: process.env.PR,
    base: process.env.BASE_BRANCH,
    head: process.env.HEAD_SHA,
    mode: process.env.TRIAGE_MODE || 'merge',
    currentRun: process.env.GITHUB_RUN_ID,
  })
  console.log(JSON.stringify(result))
}

module.exports = { discoverEligibility }
