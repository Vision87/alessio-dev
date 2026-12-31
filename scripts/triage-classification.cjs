const { execFileSync } = require('node:child_process')
const { readFileSync } = require('node:fs')

const shaPattern = /^[0-9a-f]{40}$/
const knownTypes = new Set([
  'version-update:semver-patch',
  'version-update:semver-minor',
  'version-update:semver-major',
])

function selectCandidates(pages, { base, sha = '', target = '', slot = 0, limit = 3 }) {
  if (!Array.isArray(pages) || pages.some((page) => !Array.isArray(page))) {
    throw new Error('Incomplete pull request listing')
  }
  const candidates = pages.flat().filter((pull) =>
    Number.isSafeInteger(pull.number) && pull.state === 'open' && pull.draft === false &&
    pull.user?.login === 'dependabot[bot]' && pull.base?.ref === base &&
    shaPattern.test(pull.head?.sha || '') && Array.isArray(pull.labels) &&
    !pull.labels.some((label) => label.name === 'no-auto-merge') &&
    (!sha || pull.head.sha === sha) && (!target || String(pull.number) === String(target)),
  ).sort((a, b) => a.number - b.number)
  if (!candidates.length) return []
  const offset = (slot * limit) % candidates.length
  return candidates.slice(offset).concat(candidates.slice(0, offset))
    .slice(0, limit).map((pull) => ({ pr: pull.number, head: pull.head.sha }))
}

function parseYaml(document) {
  if (Buffer.byteLength(document) > 128 * 1024) throw new Error('Metadata is too large')
  const ruby = [
    "require 'yaml'",
    "require 'json'",
    'puts JSON.generate(YAML.safe_load(STDIN.read, permitted_classes: [], permitted_symbols: [], aliases: false))',
  ].join('; ')
  return JSON.parse(execFileSync('ruby', ['-e', ruby], {
    input: document, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1024 * 1024,
  }))
}

function versionType(before, after) {
  const version = /^v?\d+(?:\.\d+){0,2}(?:[-+][0-9A-Za-z.-]+)?$/
  if (!version.test(before || '') || !version.test(after || '')) return ''
  const oldParts = /^v?(\d+)(?:\.(\d+))?/.exec(before || '')
  const newParts = /^v?(\d+)(?:\.(\d+))?/.exec(after || '')
  if (!oldParts || !newParts || before === after) return ''
  if (oldParts[1] !== newParts[1]) return 'version-update:semver-major'
  if (!oldParts[2] || !newParts[2] || oldParts[2] !== newParts[2]) return 'version-update:semver-minor'
  return 'version-update:semver-patch'
}

function metadataForCommits(commits, parse = parseYaml) {
  const dependencies = []
  for (const commit of commits) {
    if (commit.author?.login !== 'dependabot[bot]') continue
    if (commit.commit?.verification?.verified !== true) throw new Error('Dependabot commit is not verified')
    const message = commit.commit?.message
    if (typeof message !== 'string') throw new Error('Dependabot commit metadata is unavailable')
    const fragment = /^---\r?\n([\s\S]*?)\r?\n\.\.\.(?:\r?\n|$)/m.exec(message)
    if (!fragment) throw new Error('Dependabot metadata is unavailable')
    const metadata = parse(fragment[1])
    const updates = metadata?.['updated-dependencies']
    if (!Array.isArray(updates) || !updates.length) throw new Error('Dependabot metadata is incomplete')
    const bump = /^Bumps .* from (v?\d[^ ]*) to (v?\d[^ ]*)\.$/m.exec(message)
    const requirement = /^[^\n]*[Uu]pdate .* requirement from \S*? ?(v?\d\S*) to \S*? ?(v?\d\S*)/m.exec(message)
    const versionsByName = new Map()
    for (const match of message.matchAll(/^Updates `(\S+)` (?:from (\S+) )?to (\S+)$/gm)) {
      const versions = versionsByName.get(match[1]) || []
      versions.push({ before: match[2] || '', after: match[3] })
      versionsByName.set(match[1], versions)
    }
    const seen = new Map()
    for (const [index, update] of updates.entries()) {
      if (typeof update?.['dependency-name'] !== 'string' || !update['dependency-name']) {
        throw new Error('Dependabot dependency identity is unavailable')
      }
      const name = update['dependency-name']
      const count = seen.get(name) || 0
      seen.set(name, count + 1)
      const versions = versionsByName.get(name)?.[count]
      const fallback = index === 0 ? bump || requirement : null
      let type = update['update-type']
      if (!type) {
        const before = versions?.before || fallback?.[1]
        const after = String(update['dependency-version'] || versions?.after || fallback?.[2] || '')
        type = versionType(before, after)
      }
      if (!knownTypes.has(type)) throw new Error('Dependabot update type is unknown')
      const group = metadata['dependency-group'] || /^dependency-group:\s*(\S+)/m.exec(message)?.[1] || ''
      dependencies.push({ name, type, group })
    }
  }
  if (!dependencies.length) throw new Error('No verified Dependabot update')
  if (dependencies.some((entry) => entry.type.endsWith('semver-major')) &&
      (dependencies.length !== 1 || dependencies[0].group)) {
    throw new Error('Grouped major updates are not eligible')
  }
  return dependencies
}

function labelDecision(pull, head, eventPages, { failure, attestedRemovalId } = {}) {
  if (
    pull?.state !== 'open' || pull.draft !== false || pull.head?.sha !== head ||
    !Array.isArray(pull.labels) || !Array.isArray(eventPages) ||
    eventPages.some((page) => !Array.isArray(page))
  ) return 'waiting'
  if (pull.labels.some((label) => label.name === 'no-auto-merge')) return 'ineligible'
  const labelled = pull.labels.some((label) => label.name === 'auto-merge')
  const relevant = []
  const updates = []
  for (const event of eventPages.flat()) {
    if (!event || typeof event.event !== 'string') return 'waiting'
    if (['labeled', 'unlabeled'].includes(event.event) && !event.label?.name) return 'waiting'
    if (['labeled', 'unlabeled'].includes(event.event) && event.label.name === 'auto-merge') {
      if (!Number.isSafeInteger(event.id)) return 'waiting'
      relevant.push(event)
    }
    if (event.event === 'head_ref_force_pushed') updates.push(event)
  }
  relevant.sort((a, b) => a.id - b.id)
  let humanOptOut = false
  for (const event of relevant) {
    if (!event.actor || !['User', 'Bot'].includes(event.actor.type)) return 'waiting'
    if (event.event === 'unlabeled' && event.actor.type === 'User') humanOptOut = true
    if (event.event === 'labeled' && event.actor.type === 'User') humanOptOut = false
  }
  if (humanOptOut) return 'ineligible'
  const removal = relevant.filter((event) => event.event === 'unlabeled').at(-1)
  if (removal) {
    const last = relevant.at(-1)
    if (labelled && last.event === 'labeled' && last.actor.type === 'User') return 'already-labelled'
    if (labelled && attestedRemovalId === removal.id) return 'already-labelled'
    if (!failure) return 'needs-fresh-evidence'
    const created = Date.parse(failure.createdAt || '')
    const fresh = failure.removalId === removal.id && shaPattern.test(failure.head || '') &&
      failure.head !== head && Number.isFinite(created) && updates.some((event) =>
        Number.isSafeInteger(event.id) && event.id > removal.id &&
        event.actor?.login === 'dependabot[bot]' && event.actor?.type === 'Bot' &&
        event.commit_id === head && Date.parse(event.created_at || '') > created,
      )
    if (!fresh) return 'ineligible'
  }
  return labelled ? 'already-labelled' : 'label'
}

function latestRemovalId(eventPages) {
  const removals = eventPages.flat().filter((event) =>
    event.event === 'unlabeled' && event.label?.name === 'auto-merge',
  )
  return removals.length ? Math.max(...removals.map((event) => event.id)) : null
}

function ghJson(args) {
  return JSON.parse(execFileSync('gh', ['api', ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
  }))
}

function inspectCandidate({ repository, pr, head, base }, api = ghJson, findFailure) {
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') ||
        !/^[1-9]\d*$/.test(String(pr)) || !shaPattern.test(head || '')) {
      throw new Error('Invalid candidate identification')
    }
    const root = `repos/${repository}`
    const pull = api([`${root}/pulls/${pr}`])
    const pages = api([`${root}/pulls/${pr}/commits?per_page=100`, '--paginate', '--slurp'])
    const history = api([`${root}/issues/${pr}/events?per_page=100`, '--paginate', '--slurp'])
    if (!Array.isArray(pages) || pages.some((page) => !Array.isArray(page))) {
      throw new Error('Commit listing is incomplete')
    }
    const commits = pages.flat()
    if (pull.user?.login !== 'dependabot[bot]' || pull.base?.ref !== base ||
        !Number.isSafeInteger(pull.commits) || commits.length !== pull.commits ||
        commits.at(-1)?.sha !== head) throw new Error('Candidate changed or commit listing is incomplete')
    let decision = labelDecision(pull, head, history)
    if (decision === 'needs-fresh-evidence') {
      const lookup = findFailure || (() => require('./triage-eligibility.cjs').discoverEligibility({
        repository, pr, head, base, mode: 'failure',
      }, api))
      const failure = lookup()
      if (failure.state !== 'eligible') return { state: 'waiting', reason: 'Failed-head evidence is unavailable; an operator must review and re-add the label' }
      decision = labelDecision(pull, head, history, { failure })
    }
    if (!['label', 'already-labelled'].includes(decision)) return { state: decision, reason: 'Label history or candidate state prevents classification' }
    const metadata = metadataForCommits(commits)
    return {
      state: 'eligible', decision, metadata,
      source: commits.filter((commit) => commit.author?.login === 'dependabot[bot]').map((commit) => commit.sha),
      removalId: latestRemovalId(history),
    }
  } catch (error) {
    return { state: 'waiting', reason: error.message }
  }
}

if (require.main === module) {
  if (process.argv[2] === 'select') {
    const pages = JSON.parse(readFileSync(0, 'utf8'))
    console.log(JSON.stringify(selectCandidates(pages, {
      base: process.env.BASE_BRANCH, sha: process.env.SOURCE_SHA, target: process.env.TARGET,
      slot: Math.floor(Date.now() / 1800000),
    })))
  } else {
    console.log(JSON.stringify(inspectCandidate({
      repository: process.env.GH_REPO, pr: process.env.PR, head: process.env.HEAD_SHA,
      base: process.env.BASE_BRANCH,
    })))
  }
}

module.exports = { selectCandidates, metadataForCommits, labelDecision, latestRemovalId, inspectCandidate }
