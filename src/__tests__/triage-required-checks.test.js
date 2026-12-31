const { assessRequiredChecks, discover } = require('../../scripts/triage-required-checks.cjs')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, readFileSync, unlinkSync, rmdirSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')

function runWorkflowStep(name, state, reason = '') {
  const workflow = readFileSync(path.join(process.cwd(), '.github/workflows/triage-merge.yml'), 'utf8').split('\n')
  const start = workflow.findIndex((line) => line.trim() === `- name: ${name}`)
  if (start < 0) throw new Error(`Missing workflow step: ${name}`)
  const run = workflow.findIndex((line, index) => index > start && line === '        run: |')
  if (run < 0) throw new Error(`Missing workflow script: ${name}`)
  const script = []
  for (const line of workflow.slice(run + 1)) {
    if (line && !line.startsWith('          ')) break
    script.push(line.slice(10))
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'triage-step-test-'))
  const output = path.join(dir, 'output')
  const summary = path.join(dir, 'summary')
  const calls = path.join(dir, 'calls')
  const mocks = [
    'node() { printf "{}\\n"; }',
    'jq() { case "$2" in .state) printf "%s\\n" "$MOCK_STATE";; *) printf "%s\\n" "$MOCK_REASON";; esac; }',
    'gh() { printf "%s\\n" "$*" >> "$MOCK_CALLS"; }',
  ].join('\n')
  try {
    const result = spawnSync('bash', ['-e', '-c', `${mocks}\n${script.join('\n')}`], {
      encoding: 'utf8',
      env: {
        ...process.env, MOCK_STATE: state, MOCK_REASON: reason, MOCK_CALLS: calls,
        GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary, PR: '30',
        FAILED_STEP: `required checks: ${reason}`, RUN_URL: 'https://example.test/run',
      },
    })
    const read = (file) => {
      try { return readFileSync(file, 'utf8') } catch { return '' }
    }
    return { status: result.status, output: read(output), calls: read(calls) }
  } finally {
    for (const file of [output, summary, calls]) {
      try { unlinkSync(file) } catch {}
    }
    rmdirSync(dir)
  }
}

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
  const previewCandidate = (preview) => {
    const data = candidate([check()])
    data.branch.protection.required_status_checks.contexts.push('Playwright preview validation')
    data.branch.protection.required_status_checks.checks.push({
      context: 'Playwright preview validation', app_id: 15368,
    })
    if (preview) data.head.statusCheckRollup.contexts.nodes.push(
      check({ name: 'Playwright preview validation', ...preview }),
    )
    return data
  }

  test.each([
    ['missing', null],
    ['pending', { status: 'IN_PROGRESS', conclusion: null }],
    ['awaiting approval', { conclusion: 'ACTION_REQUIRED' }],
  ])('waits for %s Preview validation', (_, preview) => {
    const result = assessRequiredChecks(previewCandidate(preview))
    expect(result.state).toBe('waiting')
    expect(result.reason).toContain('Playwright preview validation')
  })

  test('reports failed Preview validation and accepts only a current success', () => {
    const failed = assessRequiredChecks(previewCandidate({ conclusion: 'FAILURE' }))
    expect(failed.state).toBe('failure')
    expect(failed.reason).toContain('Playwright preview validation')
    const passed = previewCandidate({})
    expect(assessRequiredChecks(passed).state).toBe('success')
    passed.pull.headRefOid = 'changed'
    expect(assessRequiredChecks(passed).state).toBe('waiting')
  })

  test('routes Preview failure to the existing label-removal report step', () => {
    const failed = assessRequiredChecks(previewCandidate({ conclusion: 'FAILURE' }))
    const inspected = runWorkflowStep('Inspect required checks', failed.state, failed.reason)
    expect(inspected.status).toBe(1)
    expect(inspected.output).toContain('failed_step=required checks: Playwright preview validation')
    const report = runWorkflowStep('Remove the label and comment', failed.state, failed.reason)
    expect(report.status).toBe(0)
    expect(report.calls).toContain('pr edit 30 --remove-label auto-merge')
    expect(report.calls).toContain('pr comment 30')

    const waiting = assessRequiredChecks(previewCandidate(null))
    const waitingStep = runWorkflowStep('Inspect required checks', waiting.state, waiting.reason)
    expect(waitingStep.status).toBe(0)
    expect(waitingStep.output).toContain('state=waiting')
    expect(waitingStep.output).not.toContain('failed_step=')
  })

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
