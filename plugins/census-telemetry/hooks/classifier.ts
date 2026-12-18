// On-device prompt classifier, heuristics only for now (a small local model
// may replace or back it later). It reads the prompt and returns one label.
// The text is never stored, logged or sent, and nothing but the label leaves
// this function.

export type PromptClass = 'initial' | 'clarification' | 'refinement' | 'correction' | 'unclassified'

// The person says the last result was wrong or unwanted.
const CORRECTION = [
  /^\s*(no|nope|nah|wrong|incorrect)\b/,
  /\b(that|this|it)(?:'s| is| was)\s+(?:not (?:right|correct|what i)|wrong|incorrect|broken)\b/,
  /\byou(?:'re| are) (?:wrong|mistaken)\b/,
  /\b(doesn'?t|does not|didn'?t|did not|isn'?t|is not|won'?t|still (doesn'?t|fails?|broken|not))\b.*\b(work|working|pass|passing|compile|run|fix(ed)?)\b/,
  /\b(you (broke|missed|forgot|removed|deleted|ignored|misunderstood)|i (said|meant|asked)|not what i (asked|wanted|meant)|undo|revert|roll ?back|try again|start over)\b/,
  /\b(error|exception|traceback|failed|failing|bug)\b.*\b(again|still|now)\b/,
]

// The person asks something rather than directs something.
const CLARIFICATION = [
  /\?\s*$/,
  /^\s*(what|why|how|where|when|which|who|can you (explain|tell|show)|could you (explain|tell|show)|do you|does|is there|are there|did you|explain|tell me|walk me through)\b/,
  /\b(what do you mean|i don'?t understand|not sure (what|why|how)|can you clarify)\b/,
]

// The person adjusts or builds on the last result.
const REFINEMENT = [
  /^\s*(also|and|now|then|next|additionally|plus|instead)\b/,
  /^\s*(add|change|rename|move|remove|update|make|use|replace|tweak|simplify|extract|reduce|increase|shorten|rewrite|refactor|tighten|split|merge)\b/,
  /\b(instead|as well|too|while you'?re at it|a bit more|a little|slightly)\b/,
]

const matches = (patterns: readonly RegExp[], text: string) => patterns.some(pattern => pattern.test(text))

// `isFirst`: nothing has been asked yet in this unit of work. A first prompt
// is `initial` whatever it says.
export function classifyPrompt(text: string, isFirst: boolean): PromptClass {
  if (isFirst) return 'initial'
  const prompt = text.toLowerCase().trim()
  if (prompt === '') return 'unclassified'
  if (matches(CORRECTION, prompt)) return 'correction'
  if (matches(CLARIFICATION, prompt)) return 'clarification'
  if (matches(REFINEMENT, prompt)) return 'refinement'
  return 'unclassified'
}
