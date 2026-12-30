import type { EngineInterface } from 'claude-code'

import { ROLES, emptyRollup, utcDay } from './rollup'
import type { DailyRollup, Role } from './rollup'

// $.store keys. `rollup:<day>` holds the not-yet-sent rollup for that day.
export const ENABLED = 'enabled'
export const ROLE = 'role'
export const ROLLUP_PREFIX = 'rollup:'

export async function isEnabled($: EngineInterface): Promise<boolean> {
  return (await $.store.get(ENABLED)) === true
}

export async function role($: EngineInterface): Promise<Role> {
  const stored = await $.store.get(ROLE)
  return ROLES.find(one => one === stored) ?? 'other'
}

export async function todaysRollup($: EngineInterface): Promise<DailyRollup> {
  const day = utcDay(await $.clock.now())
  const buffered = await $.store.get(ROLLUP_PREFIX + day)
  return (buffered as DailyRollup | undefined) ?? emptyRollup(day, await role($))
}

export async function dropBuffered($: EngineInterface): Promise<number> {
  const keys = (await $.store.keys()).filter(key => key.startsWith(ROLLUP_PREFIX))
  await Promise.all(keys.map(key => $.store.delete(key)))
  return keys.length
}
