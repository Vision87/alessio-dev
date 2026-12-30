const { readFileSync } = require('node:fs')

function selectCandidates(pages, { base, target = '', sha = '', skip = '', slot, limit = 3 }) {
  if (!Array.isArray(pages) || pages.some((page) => !Array.isArray(page))) {
    throw new Error('Incomplete pull request listing')
  }
  const candidates = pages.flat()
    .filter((pull) =>
      Number.isSafeInteger(pull.number) && pull.state === 'open' && pull.draft === false &&
      pull.base?.ref === base && pull.user?.login === 'dependabot[bot]' &&
      Array.isArray(pull.labels) && pull.labels.some((label) => label.name === 'auto-merge') &&
      !pull.labels.some((label) => label.name === 'no-auto-merge') &&
      String(pull.number) !== String(skip),
    )
    .sort((a, b) => a.number - b.number)
  if (!candidates.length) return []
  if (sha) {
    const matches = candidates.filter((pull) => pull.head?.sha === sha)
    if (!matches.length) return []
    target = String(matches[0].number)
  }
  const first = target ? candidates.find((pull) => String(pull.number) === String(target)) : null
  if (target && !first) return []
  const offset = (slot * limit) % candidates.length
  const rotated = candidates.slice(offset).concat(candidates.slice(0, offset))
  const selected = first ? [first, ...rotated.filter((pull) => pull.number !== first.number)] : rotated
  return selected.slice(0, limit).map((pull) => pull.number)
}

if (require.main === module) {
  const pages = JSON.parse(readFileSync(0, 'utf8'))
  const selected = selectCandidates(pages, {
    base: process.env.BASE_BRANCH,
    target: process.env.TARGET,
    sha: process.env.SHA,
    skip: process.env.INPUT_SKIP,
    slot: Math.floor(Date.now() / 1800000),
  })
  console.log(selected.join('\n'))
}

module.exports = { selectCandidates }
