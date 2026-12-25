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

// Function declarations, not arrow consts: the engine only follows `$` into a
// declaration when it is passed across a module boundary.
export function recordLabel($: EngineInterface, group: NoisedGroup, label: string, rng?: Rng) {
  return update($, rollup => recordEvent(rollup, group, label, rng))
}

export function recordWorkedTicket($: EngineInterface, turnsBucket: string, workType: string, rng?: Rng) {
  return update($, rollup => recordTicket(rollup, turnsBucket, workType, rng))
}
