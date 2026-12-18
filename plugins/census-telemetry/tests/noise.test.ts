// Pure logic: these never touch the engine's `$`.
import { expect, test } from 'claude-code/testing'

import { debias, randomizedResponse, recordEvent, recordTicket, secureRng } from '../hooks/noise'
import type { Rng } from '../hooks/noise'
import { emptyRollup } from '../hooks/rollup'

// Seeded, so the statistical tests don't flake.
function mulberry32(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

const CATEGORIES = ['a', 'b', 'c', 'd'] as const

test('p_truth of 1 never changes the label', () => {
  const rng = mulberry32(1)
  for (let i = 0; i < 1000; i++) expect(randomizedResponse('b', CATEGORIES, 1, rng)).toBe('b')
})

test('the true label comes back with probability p + (1 - p) / k', () => {
  const rng = mulberry32(2)
  const p = 0.75
  const trials = 100_000
  let kept = 0
  for (let i = 0; i < trials; i++) if (randomizedResponse('b', CATEGORIES, p, rng) === 'b') kept++
  const expected = p + (1 - p) / CATEGORIES.length
  expect(Math.abs(kept / trials - expected)).toBeLessThan(0.01)
})

test('every other label is equally likely', () => {
  const rng = mulberry32(3)
  const seen: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 }
  for (let i = 0; i < 100_000; i++) {
    const reported = randomizedResponse('b', CATEGORIES, 0.5, rng)
    seen[reported] = (seen[reported] ?? 0) + 1
  }
  const expected = (1 - 0.5) / 4
  for (const label of ['a', 'c', 'd']) expect(Math.abs((seen[label] ?? 0) / 100_000 - expected)).toBeLessThan(0.01)
})

test('rejects a bad p_truth or an unknown label', () => {
  expect(() => randomizedResponse('a', CATEGORIES, 0, mulberry32(1))).toThrow()
  expect(() => randomizedResponse('a', CATEGORIES, 1.5, mulberry32(1))).toThrow()
  expect(() => randomizedResponse('a', CATEGORIES, Number.NaN, mulberry32(1))).toThrow()
  expect(() => randomizedResponse('z', CATEGORIES, 0.75, mulberry32(1))).toThrow()
})

test('recordEvent adds exactly one event and leaves its input alone', () => {
  const before = emptyRollup('2026-10-20', 'engineer')
  const after = recordEvent(before, 'prompt_class', 'correction', mulberry32(4))
  const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

  expect(total(before.activity.prompt_class)).toBe(0)
  expect(total(after.activity.prompt_class)).toBe(1)
  expect(total(after.activity.agents)).toBe(0)
})

test('recordEvent rejects a label outside the group', () => {
  expect(() => recordEvent(emptyRollup('2026-10-20', 'qa'), 'agents', 'correction')).toThrow()
})

test('recordTicket counts the ticket once and noises both labels', () => {
  const rollup = recordTicket(emptyRollup('2026-10-20', 'qa'), '6-15', 'bug', mulberry32(5))
  const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

  expect(rollup.activity.tickets_worked).toBe(1)
  expect(total(rollup.activity.turns_per_ticket)).toBe(1)
  expect(total(rollup.activity.work_type)).toBe(1)
})

test('debias recovers the true counts across many devices', () => {
  const rng = mulberry32(6)
  const truth = { initial: 20_000, clarification: 50_000, refinement: 30_000, correction: 0, unclassified: 0 }
  let rollup = emptyRollup('2026-10-20', 'engineer')
  for (const [label, n] of Object.entries(truth)) {
    for (let i = 0; i < n; i++) rollup = recordEvent(rollup, 'prompt_class', label, rng)
  }

  const estimate = debias(rollup.activity.prompt_class, rollup.privacy.p_truth)
  for (const [label, n] of Object.entries(truth)) {
    expect(Math.abs((estimate[label] ?? 0) - n)).toBeLessThan(1500)
  }
})

test('secureRng stays in [0, 1)', () => {
  const rng = secureRng()
  for (let i = 0; i < 10_000; i++) {
    const n = rng()
    expect(n >= 0 && n < 1).toBe(true)
  }
})
