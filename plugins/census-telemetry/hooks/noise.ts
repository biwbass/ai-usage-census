import type { DailyRollup } from './rollup'

// Uniform in [0, 1).
export type Rng = () => number

// Noise is the whole privacy guarantee, so it must not come from Math.random.
export function secureRng(): Rng {
  const words = new Uint32Array(2)
  return () => {
    crypto.getRandomValues(words)
    // 32 + 21 = 53 random bits, the width of a double's mantissa.
    return ((words[0] ?? 0) * 2 ** 21 + ((words[1] ?? 0) >>> 11)) / 2 ** 53
  }
}

// k-ary randomized response. Keep the true label with probability `pTruth`;
// otherwise report one drawn uniformly from the whole category, which can
// turn out to be the true label again. So a label is reported truthfully with
// probability `pTruth + (1 - pTruth) / k`.
export function randomizedResponse<T>(truth: T, categories: readonly T[], pTruth: number, rng: Rng): T {
  if (!(pTruth > 0 && pTruth <= 1)) throw new RangeError(`p_truth must be in (0, 1], got ${pTruth}`)
  if (!categories.includes(truth)) throw new RangeError(`unknown label: ${String(truth)}`)
  if (rng() < pTruth) return truth
  return categories[Math.floor(rng() * categories.length)] as T
}

// The rollup groups whose counts are labelled events, so each gets noise.
export type NoisedGroup = Exclude<keyof DailyRollup['activity'], 'tickets_worked'>

// Noise one labelled event and count the result. Noise is applied here, as
// the event happens, so the buffered rollup never holds a true tally.
export function recordEvent(rollup: DailyRollup, group: NoisedGroup, label: string, rng: Rng = secureRng()): DailyRollup {
  const counts: Record<string, number> = rollup.activity[group]
  const reported = randomizedResponse(label, Object.keys(counts), rollup.privacy.p_truth, rng)
  return {
    ...rollup,
    activity: { ...rollup.activity, [group]: { ...counts, [reported]: (counts[reported] ?? 0) + 1 } },
  }
}

// A ticket is counted exactly once. Its turn bucket and work type are noised
// independently of each other.
export function recordTicket(
  rollup: DailyRollup,
  turnsBucket: string,
  workType: string,
  rng: Rng = secureRng(),
): DailyRollup {
  const noised = recordEvent(recordEvent(rollup, 'turns_per_ticket', turnsBucket, rng), 'work_type', workType, rng)
  return { ...noised, activity: { ...noised.activity, tickets_worked: noised.activity.tickets_worked + 1 } }
}

// Server side: an unbiased estimate of the true counts behind many devices'
// summed noisy counts for one group. Estimates can be fractional or below zero.
export function debias(observed: Record<string, number>, pTruth: number): Record<string, number> {
  const labels = Object.keys(observed)
  const total = labels.reduce((sum, label) => sum + (observed[label] ?? 0), 0)
  const spread = (total * (1 - pTruth)) / labels.length
  return Object.fromEntries(labels.map(label => [label, ((observed[label] ?? 0) - spread) / pTruth]))
}
