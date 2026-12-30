const { assessRequiredChecks, discover } = require('../../scripts/triage-required-checks.cjs')

const check = (overrides = {}) => ({
  __typename: 'CheckRun',
  name: 'CI',
  status: 'COMPLETED',
  conclusion: 'SUCCESS',
  isRequired: true,
  checkSuite: { app: { databaseId: 15368 } },
  ...overrides,
})

const commit = (oid, nodes = []) => ({
  oid,
  statusCheckRollup: { contexts: { nodes, pageInfo: { hasNextPage: false } } },
})

const candidate = (headNodes = [check()], mergeNodes = []) => ({
  branch: {
    protected: true,
    protection: {
      enabled: true,
      required_status_checks: {
        contexts: ['CI'],
        checks: [{ context: 'CI', app_id: 15368 }],
      },
    },
  },
  rulePages: [[]],
  pull: { headRefOid: 'head', baseRefOid: 'base', mergeStateStatus: 'CLEAN' },
  head: commit('head', headNodes),
  merge: commit('merge', mergeNodes),
  expectedHead: 'head',
  expectedBase: 'base',
})

describe('required triage checks', () => {
  test('accepts a required result from the configured app', () => {
    expect(assessRequiredChecks(candidate()).state).toBe('success')
  })

  test.each([
    ['missing', []],
    ['pending', [check({ status: 'IN_PROGRESS', conclusion: null })]],
    ['approval required', [check({ conclusion: 'ACTION_REQUIRED' })]],
    ['wrong provider', [check({ checkSuite: { app: { databaseId: 1 } } })]],
    ['unrecognized required result', [check({ isRequired: false })]],
    ['ambiguous results', [check(), check()]],
  ])('waits for %s', (_, checks) => {
    expect(assessRequiredChecks(candidate(checks)).state).toBe('waiting')
  })

  test('reports a genuine failure from the configured provider', () => {
    expect(assessRequiredChecks(candidate([check({ conclusion: 'FAILURE' })])).state).toBe('failure')
  })

  test('reports a genuine failure even if another required check is pending', () => {
    const data = candidate([check({ conclusion: 'FAILURE' })])
    data.rulePages = [[{
      type: 'required_status_checks',
      parameters: { required_status_checks: [{ context: 'Other', integration_id: 44 }] },
    }]]
    expect(assessRequiredChecks(data).state).toBe('failure')
  })

  test('prefers the current synthetic merge result when both commits report the check', () => {
    const data = candidate([check()], [check({ status: 'QUEUED', conclusion: null })])
    expect(assessRequiredChecks(data).state).toBe('waiting')
  })

  test('fails closed for stale heads, incomplete policy and paginated rollups', () => {
    const stale = candidate()
    stale.pull.headRefOid = 'older'
    expect(assessRequiredChecks(stale).state).toBe('waiting')

    const incomplete = candidate()
    incomplete.branch.protection.required_status_checks.checks = []
    expect(assessRequiredChecks(incomplete).state).toBe('waiting')

    const paginated = candidate()
    paginated.head.statusCheckRollup.contexts.pageInfo.hasNextPage = true
    expect(assessRequiredChecks(paginated).state).toBe('waiting')
  })

  test('requires ruleset checks and verifies their integration identity', () => {
    const data = candidate()
    data.rulePages = [[{
      type: 'required_status_checks',
      parameters: { required_status_checks: [{ context: 'Security', integration_id: 44 }] },
    }]]
    expect(assessRequiredChecks(data).state).toBe('waiting')
    data.head.statusCheckRollup.contexts.nodes.push(
      check({ name: 'Security', checkSuite: { app: { databaseId: 44 } } }),
    )
    expect(assessRequiredChecks(data).state).toBe('success')
  })

  test('requires both a status and a check of the same name to pass', () => {
    const data = candidate([
      check(),
      { __typename: 'StatusContext', context: 'CI', state: 'FAILURE', isRequired: true },
    ])
    data.branch.protection.required_status_checks.checks[0].app_id = null
    expect(assessRequiredChecks(data).state).toBe('failure')
  })

  test('does not trust an app-restricted status without verifiable app identity', () => {
    const data = candidate([
      { __typename: 'StatusContext', context: 'CI', state: 'SUCCESS', isRequired: true },
    ])
    expect(assessRequiredChecks(data).state).toBe('waiting')
  })

  test('waits when GitHub policy or check APIs are inaccessible', () => {
    const result = discover({
      repository: 'owner/repo', pr: 1, base: 'main', head: 'head', baseSha: 'base',
    }, () => { throw new Error('unavailable') })
    expect(result.state).toBe('waiting')
  })
})
