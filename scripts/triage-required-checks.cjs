const { execFileSync } = require('node:child_process')

const query = `
  query($owner: String!, $repo: String!, $number: Int!, $sha: String!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        headRefOid
        baseRefOid
        mergeStateStatus
      }
      object(expression: $sha) {
        ... on Commit {
          oid
          statusCheckRollup {
            contexts(first: 100) {
              pageInfo { hasNextPage }
              nodes {
                __typename
                ... on CheckRun {
                  name status conclusion isRequired(pullRequestNumber: $number)
                  detailsUrl
                  checkSuite { app { databaseId } }
                }
                ... on StatusContext {
                  context state isRequired(pullRequestNumber: $number) targetUrl
                }
              }
            }
          }
        }
      }
    }
  }
`

const waiting = (reason) => ({ state: 'waiting', reason })

function requiredChecks(branch, rulePages) {
  if (
    typeof branch?.protected !== 'boolean' ||
    (branch.protected && branch.protection?.enabled !== true) ||
    !Array.isArray(rulePages) ||
    rulePages.some((page) => !Array.isArray(page))
  ) {
    throw new Error('Branch protection or ruleset information is incomplete')
  }

  const required = []
  const policy = branch.protection?.required_status_checks
  if (policy != null) {
    if (!Array.isArray(policy.checks) || !Array.isArray(policy.contexts)) {
      throw new Error('Required branch checks are incomplete')
    }
    for (const context of policy.contexts) {
      if (!policy.checks.some((check) => check.context === context)) {
        throw new Error(`Missing source for required check ${context}`)
      }
    }
    required.push(...policy.checks.map((check) => ({
      context: check.context,
      app: check.app_id,
    })))
  }

  for (const rule of rulePages.flat()) {
    if (typeof rule?.type !== 'string') {
      throw new Error('Ruleset information is incomplete')
    }
    if (rule.type === 'required_status_checks') {
      const checks = rule.parameters?.required_status_checks
      if (!Array.isArray(checks)) throw new Error('Ruleset checks are incomplete')
      required.push(...checks.map((check) => ({
        context: check.context,
        app: check.integration_id ?? null,
      })))
    }
    if (rule.type === 'workflows') {
      throw new Error('Required workflow rules need separate verification')
    }
  }

  for (const check of required) {
    if (
      typeof check.context !== 'string' || !check.context ||
      !(check.app === null || Number.isSafeInteger(check.app))
    ) {
      throw new Error('Required check source is incomplete')
    }
  }
  return required
}

function contexts(commit, sha) {
  if (!commit || commit.oid !== sha) throw new Error('Commit data is unavailable')
  const rollup = commit.statusCheckRollup
  if (rollup === null) return []
  const list = rollup?.contexts
  if (
    !Array.isArray(list?.nodes) || list.pageInfo?.hasNextPage !== false ||
    list.nodes.some((node) => !node)
  ) {
    throw new Error('Check results are incomplete')
  }
  return list.nodes
}

function assessRequiredChecks({ branch, rulePages, pull, head, merge, expectedHead, expectedBase }) {
  try {
    const required = requiredChecks(branch, rulePages)
    if (
      !expectedHead || !expectedBase || pull?.headRefOid !== expectedHead ||
      pull?.baseRefOid !== expectedBase || !merge?.oid
    ) {
      return waiting('Pull request head, base, or merge commit changed')
    }
    const headChecks = contexts(head, expectedHead)
    const mergeChecks = contexts(merge, merge.oid)
    const failures = []
    const blockers = []

    for (const { context, app } of required) {
      const nameMatches = (item) => item.name === context || item.context === context
      const onMerge = mergeChecks.filter(nameMatches)
      const candidates = onMerge.length ? onMerge : headChecks.filter(nameMatches)
      if (!candidates.length) {
        blockers.push(`${context}: missing`)
        continue
      }

      const types = new Set(candidates.map((item) => item.__typename))
      for (const type of types) {
        const matching = candidates.filter((item) => item.__typename === type)
        if (matching.length !== 1) {
          blockers.push(`${context}: ambiguous results`)
          continue
        }
        const item = matching[0]
        if (item.isRequired !== true) {
          blockers.push(`${context}: result is not recognized as required`)
          continue
        }
        if (type === 'CheckRun') {
          if (app !== null && app !== -1 && item.checkSuite?.app?.databaseId !== app) {
            blockers.push(`${context}: untrusted check provider`)
          } else if (item.status !== 'COMPLETED') {
            blockers.push(`${context}: ${item.status || 'pending'}`)
          } else if (['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(item.conclusion)) {
            continue
          } else if (['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE'].includes(item.conclusion)) {
            failures.push(`${context}: ${item.conclusion} ${item.detailsUrl || ''}`.trim())
          } else {
            blockers.push(`${context}: ${item.conclusion || 'pending'}`)
          }
        } else if (type === 'StatusContext') {
          if (app !== null && app !== -1) {
            blockers.push(`${context}: status provider cannot be verified`)
          } else if (item.state === 'SUCCESS') {
            continue
          } else if (['FAILURE', 'ERROR'].includes(item.state)) {
            failures.push(`${context}: ${item.state} ${item.targetUrl || ''}`.trim())
          } else {
            blockers.push(`${context}: ${item.state || 'pending'}`)
          }
        } else {
          blockers.push(`${context}: unknown check type`)
        }
      }
    }

    if (failures.length) return { state: 'failure', reason: failures.join('; ') }
    if (blockers.length) return waiting(blockers.join('; '))
    if (!['CLEAN', 'HAS_HOOKS'].includes(pull.mergeStateStatus)) {
      return waiting(`GitHub merge state: ${pull.mergeStateStatus || 'unknown'}`)
    }
    return { state: 'success', reason: 'All required checks passed' }
  } catch (error) {
    return waiting(error.message)
  }
}

function ghJson(args) {
  return JSON.parse(execFileSync('gh', ['api', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 8 * 1024 * 1024,
  }))
}

function discover({ repository, pr, base, head, baseSha }, api = ghJson) {
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repository) || !/^[1-9]\d*$/.test(String(pr))) {
      throw new Error('Invalid repository or pull request')
    }
    const [owner, repo] = repository.split('/')
    const root = `repos/${repository}`
    const branch = api([`${root}/branches/${encodeURIComponent(base)}`])
    const rulePages = api([`${root}/rules/branches/${encodeURIComponent(base)}?per_page=100`, '--paginate', '--slurp'])
    const candidate = api([`${root}/pulls/${pr}`])
    if (
      candidate?.state !== 'open' || candidate.base?.ref !== base ||
      candidate.head?.sha !== head || candidate.base?.sha !== baseSha ||
      candidate.mergeable !== true || !candidate.merge_commit_sha
    ) {
      return waiting('Pull request or synthetic merge commit is not current')
    }
    const synthetic = api([`${root}/commits/${candidate.merge_commit_sha}`])
    if (
      synthetic.sha !== candidate.merge_commit_sha ||
      !Array.isArray(synthetic.parents) || synthetic.parents.length !== 2 ||
      synthetic.parents[0].sha !== baseSha || synthetic.parents[1].sha !== head
    ) {
      return waiting('Synthetic merge commit does not match the candidate')
    }

    const loadCommit = (sha) => {
      const result = api([
        'graphql', '-f', `query=${query}`, '-f', `owner=${owner}`, '-f', `repo=${repo}`,
        '-F', `number=${pr}`, '-f', `sha=${sha}`,
      ])
      if (result.errors || !result.data?.repository) throw new Error('Check lookup failed')
      return result.data.repository
    }
    const headData = loadCommit(head)
    const mergeData = loadCommit(candidate.merge_commit_sha)
    if (
      headData.pullRequest?.headRefOid !== mergeData.pullRequest?.headRefOid ||
      headData.pullRequest?.baseRefOid !== mergeData.pullRequest?.baseRefOid
    ) {
      return waiting('Pull request changed during check discovery')
    }
    const result = assessRequiredChecks({
      branch, rulePages, pull: mergeData.pullRequest, head: headData.object,
      merge: mergeData.object, expectedHead: head, expectedBase: baseSha,
    })
    if (result.state === 'waiting') {
      try {
        const pages = api([`${root}/actions/runs?head_sha=${encodeURIComponent(head)}&per_page=100`, '--paginate', '--slurp'])
        const runs = pages.flatMap((page) => page.workflow_runs)
          .filter((run) => run.head_sha === head && run.conclusion === 'action_required')
        if (runs.length) {
          result.reason += `; workflow runs requiring action: ${runs.slice(0, 5).map((run) => run.html_url).join(', ')}`
        }
      } catch {
        // The original waiting result remains authoritative if diagnostics are unavailable.
      }
    }
    return result
  } catch {
    return waiting('Required-check policy or results could not be retrieved')
  }
}

if (require.main === module) {
  const result = discover({
    repository: process.env.GH_REPO,
    pr: process.env.PR,
    base: process.env.BASE_BRANCH,
    head: process.env.HEAD_SHA,
    baseSha: process.env.BASE_SHA,
  })
  console.log(JSON.stringify(result))
}

module.exports = { assessRequiredChecks, discover }
