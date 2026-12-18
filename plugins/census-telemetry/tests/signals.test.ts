import { expect, mock, test } from 'claude-code/testing'

import { interruptSignal, isRevertCommand } from '../hooks/signals'

test('a person stopping a turn is an interrupt', () => {
  expect(interruptSignal({ source: 'user', reason: 'stop' })).toBe('interrupts')
})

test('a person denying a permission is a rejection, not an interrupt', () => {
  expect(interruptSignal({ source: 'user', reason: 'permission_denied' })).toBe('permission_rejections')
})

test('stops the system or another session caused count as nothing', () => {
  expect(interruptSignal({ source: 'system', reason: 'stop' })).toBe(undefined)
  expect(interruptSignal({ source: 'session', reason: 'stop' })).toBe(undefined)
  expect(interruptSignal({ source: 'system', reason: 'permission_denied' })).toBe(undefined)
})

test('rewinds and other endings count as nothing', () => {
  expect(interruptSignal({ source: 'user', reason: 'rewind' })).toBe(undefined)
  expect(interruptSignal({ source: 'user', reason: 'other' })).toBe(undefined)
})

test('recognises commands that throw work away', () => {
  for (const command of [
    'git revert HEAD',
    'git restore src/a.ts',
    'git checkout -- src/a.ts',
    'git checkout main -- src/a.ts',
    'git reset --hard origin/main',
    'git clean -fd',
    'git -C /tmp/x revert abc123',
    'npm test && git restore .',
    '(cd app; git reset --hard)',
  ]) {
    expect(isRevertCommand(command)).toBe(true)
  }
})

test('ignores everyday git and unrelated commands', () => {
  for (const command of [
    'git status',
    'git commit -m "revert later"',
    'git checkout main',
    'git checkout -b feature',
    'git reset HEAD file',
    'git restore-thing',
    'ls',
    'cat revert.txt',
  ]) {
    expect(isRevertCommand(command)).toBe(false)
  }
})

const OCT_20 = Date.UTC(2026, 9, 20, 15, 0, 0)

// The day's signals as the person would see them in a preview.
async function previewed($: any) {
  const ran = await $.command.run({
    command: 'telemetry',
    args: 'preview',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  const text: string = ran.text ?? ''
  return JSON.parse(text.slice(text.indexOf('{'))).activity.hard_signals as Record<string, number>
}

const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

test('nothing is recorded until opted in', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: OCT_20 })
  on('tool.call', () => ({ result: {} }))
  on('classic.Interrupt', () => ({}))

  await $.classic.Interrupt({ source: 'user', reason: 'stop' })
  await $.tool.call({ tool: 'Bash', command: 'git restore .' })

  expect(total(await previewed($))).toBe(0)
})

test('an opted-in interrupt, rejection and revert each add one noised event', async ($, on) => {
  mock.store(on, { enabled: true })
  mock.clock(on, { now: OCT_20 })
  on('tool.call', () => ({ result: {} }))
  on('classic.Interrupt', () => ({}))

  await $.classic.Interrupt({ source: 'user', reason: 'stop' })
  await $.classic.Interrupt({ source: 'user', reason: 'permission_denied' })
  await $.tool.call({ tool: 'Bash', command: 'git restore .' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.classic.Interrupt({ source: 'system', reason: 'stop' })

  expect(total(await previewed($))).toBe(3)
})
