// Decides which hard signal, if any, an engine event is. Pure, so the rules
// can be tested without an engine. These return a label only: nothing from the
// command or the interrupt (text, paths, who or when) is kept.

export type HardSignal = 'interrupts' | 'permission_rejections' | 'reverts'

// The classic Interrupt event. `rewind` and `other` aren't the person stopping
// work, so they count as nothing.
export function interruptSignal(e: { source: string; reason: string }): HardSignal | undefined {
  if (e.reason === 'permission_denied') return e.source === 'user' ? 'permission_rejections' : undefined
  if (e.reason === 'stop') return e.source === 'user' ? 'interrupts' : undefined
  return undefined
}

// A shell command that throws work away: `git revert`, `git restore`,
// `git checkout -- <path>`, `git reset --hard` or `git clean`, alone or in a
// pipeline or `&&` chain. A heuristic on the command's verbs; a quoted
// mention like `echo "git revert"` still matches, and a revert made some other
// way is missed.
const VERB = String.raw`(?:revert|restore|clean|reset\s+--hard|checkout\s+(?:\S+\s+)?--)(?![\w-])`
const REVERT = new RegExp(String.raw`(?:^|[;&|(\s])git\s+(?:-C\s+\S+\s+|-\S+\s+)*` + VERB)

export function isRevertCommand(command: string): boolean {
  return REVERT.test(command)
}
