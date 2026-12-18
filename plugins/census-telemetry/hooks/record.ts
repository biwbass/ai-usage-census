import type { EngineInterface } from 'claude-code'

import { recordEvent, recordTicket } from './noise'
import type { NoisedGroup, Rng } from './noise'
import { ROLLUP_PREFIX, isEnabled, todaysRollup } from './store'
import type { DailyRollup } from './rollup'

// What the capture workstreams call. Both do nothing unless the person has
// opted in, so a caller never needs to check. Returns whether it recorded.
async function update($: EngineInterface, change: (rollup: DailyRollup) => DailyRollup): Promise<boolean> {
  if (!(await isEnabled($))) return false
  const next = change(await todaysRollup($))
  await $.store.set(ROLLUP_PREFIX + next.day, next)
  return true
}

export const recordLabel = ($: EngineInterface, group: NoisedGroup, label: string, rng?: Rng) =>
  update($, rollup => recordEvent(rollup, group, label, rng))

export const recordWorkedTicket = ($: EngineInterface, turnsBucket: string, workType: string, rng?: Rng) =>
  update($, rollup => recordTicket(rollup, turnsBucket, workType, rng))
