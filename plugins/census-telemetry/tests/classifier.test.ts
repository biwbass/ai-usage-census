import { expect, mock, test } from 'claude-code/testing'

import { classifyPrompt } from '../hooks/classifier'
import type { PromptClass } from '../hooks/classifier'

const FOLLOW_UPS: ReadonlyArray<readonly [PromptClass, string]> = [
  ['correction', 'No, that is not what I asked for'],
  ['correction', "That's wrong, the test still fails"],
  ['correction', 'You broke the login page'],
  ['correction', 'Undo that and try again'],
  ['correction', 'it still doesnt work'],
  ['clarification', 'Why did you pick a map here?'],
  ['clarification', 'What does this function return'],
  ['clarification', 'Can you explain the retry logic'],
  ['clarification', 'I am not sure what the flag does?'],
  ['refinement', 'Also add a test for the empty case'],
  ['refinement', 'Now rename it to something shorter'],
  ['refinement', 'Make the error message friendlier'],
  ['refinement', 'Use a Set instead'],
  ['unclassified', 'ok'],
  ['unclassified', 'looks good, thanks'],
  ['unclassified', ''],
]

test('the first prompt is initial whatever it says', () => {
  for (const text of ['Fix the bug', 'Why is this slow?', 'No, wrong', '']) {
    expect(classifyPrompt(text, true)).toBe('initial')
  }
})

test('follow-ups are labelled by what they do', () => {
  for (const [label, text] of FOLLOW_UPS) {
    expect(`${text} -> ${classifyPrompt(text, false)}`).toBe(`${text} -> ${label}`)
  }
})

test('a correction outranks a question', () => {
  expect(classifyPrompt('That is wrong, why did you do it?', false)).toBe('correction')
})

// A person typing in the composer.
const typed = (text: string, extra = {}) => ({ text, wait: false, origin: { kind: 'composer' } as const, ...extra })

const OCT_20 = Date.UTC(2026, 9, 20, 15, 0, 0)

async function promptClasses($: any) {
  const ran = await $.command.run({
    command: 'telemetry',
    args: 'preview',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  const text: string = ran.text ?? ''
  return JSON.parse(text.slice(text.indexOf('{'))).activity.prompt_class as Record<string, number>
}

const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

test('nothing is recorded until opted in', async ($, on) => {
  mock.store(on)
  mock.clock(on, { now: OCT_20 })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  await $.prompt.submit(typed('Fix the bug'))

  expect(total(await promptClasses($))).toBe(0)
})

test('opted in, each person-typed prompt adds one noised label; commands and meta do not', async ($, on) => {
  mock.store(on, { enabled: true })
  mock.clock(on, { now: OCT_20 })
  on('prompt.submit', (_, e) => ({ text: e.text }))

  await $.prompt.submit(typed('Fix the bug'))
  await $.prompt.submit(typed('No, that is wrong'))
  await $.prompt.submit(typed('/telemetry preview', { command: { name: 'telemetry', args: 'preview' } }))
  await $.prompt.submit(typed('system note', { isMeta: true }))

  expect(total(await promptClasses($))).toBe(2)
})
