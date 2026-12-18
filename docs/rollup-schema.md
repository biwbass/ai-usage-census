# Daily rollup schema (draft 0.1)

Each opted-in device sends **at most one record per UTC day**. That record is
the only thing that leaves the machine. The machine-readable definition is
[`schema/daily-rollup.schema.json`](../schema/daily-rollup.schema.json), and
the mod's TypeScript type in
[`plugins/census-telemetry/hooks/rollup.ts`](../plugins/census-telemetry/hooks/rollup.ts)
mirrors it.

## Example

```json
{
  "schema_version": "0.1",
  "day": "2026-10-20",
  "org": "payments",
  "role": "engineer",
  "privacy": { "mechanism": "k-rr", "p_truth": 0.75 },
  "activity": {
    "tickets_worked": 2,
    "turns_per_ticket": { "1-5": 0, "6-15": 1, "16-40": 1, "41+": 0 },
    "work_type": { "feature": 1, "bug": 1, "chore": 0, "spike": 0, "unknown": 0 },
    "prompt_class": { "initial": 3, "clarification": 4, "refinement": 9, "correction": 2, "unclassified": 1 },
    "hard_signals": { "interrupts": 1, "permission_rejections": 0, "reverts": 0 },
    "agents": { "internal": 5, "third_party": 1 },
    "bmad_phases": { "analysis": 0, "planning": 1, "solutioning": 1, "implementation": 3 }
  }
}
```

## What each part means

| Field | Meaning | Source |
| --- | --- | --- |
| `day` | UTC day covered. No timestamps finer than this | Mod |
| `org`, `role` | The only two dimensions anything is reported by | Ticket resolution (org), developer setting (role) |
| `privacy` | Which noise mechanism and parameters produced the counts, so the server can de-bias the aggregates | Mod |
| `tickets_worked`, `turns_per_ticket`, `work_type` | How much and what kind of work. Tickets are counted, never named | Mod + ticket adapter |
| `prompt_class` | Labels from the on-device classifier | Classifier |
| `hard_signals` | Interrupts, permission rejections, reverts | Mod |
| `agents` | Agent invocations, split internal vs third-party by plugin marketplace | Mod |
| `bmad_phases` | BMAD workflow invocations by phase | Mod |

Token usage and cost don't appear here. They come from Claude Code's built-in
OpenTelemetry export and pass through the same collector, which strips
identifiers. Outcome metrics (review rounds, reopens, bugs within 30 days) are
computed on the server from PR labels and don't appear here either.

## Deliberately left out

- User, device, session or install IDs
- Ticket IDs, repository names, branch names, file paths
- Prompt or response text, in any form, including hashes
- Agent or plugin names (only internal vs third-party)
- Times finer than a day

The device also sends the record at a random moment during the following day,
so arrival time can't be used to tie a record to a person's working hours.

## How noise is applied

Noise is applied **as each event happens**, so the buffered rollup never holds
a true tally. For each labelled event (a prompt class, an agent invocation, a
BMAD phase, a hard signal, a ticket's turn bucket or work type), the device
keeps the true label with probability `p_truth`. Otherwise it reports a label
drawn uniformly from the whole category, which can be the true label again. So
a label is reported truthfully with probability `p_truth + (1 - p_truth) / k`
for a category of `k` labels. It then counts the reported label. Randomness
comes from the platform's cryptographic generator, never `Math.random`.

The server knows `p_truth` from the record, so it de-biases the sum of many
devices' counts for one category. With `n` events in total across the `k`
labels and `c_j` reported as label `j`:

```
estimate_j = (c_j - n * (1 - p_truth) / k) / p_truth
```

Estimates are unbiased but can be fractional or below zero when a label is
rare, and no single record says for sure what one person did.

`tickets_worked` is the one count that isn't noised: each ticket is counted
once, and only its labels are randomized. The mod code is in
[`hooks/noise.ts`](../plugins/census-telemetry/hooks/noise.ts) and the
de-biasing function there is what the dashboard and outcome job should reuse.

## How hard signals are detected

`hard_signals` come from engine events, never from reading what was typed:

| Signal | Counted when |
| --- | --- |
| `interrupts` | A person stops a turn (Esc, Ctrl+C). Stops by the system or another session don't count, nor does rewinding |
| `permission_rejections` | A person denies a permission prompt |
| `reverts` | A shell command that threw work away ran and succeeded: `git revert`, `git restore`, `git checkout -- <path>`, `git reset --hard` or `git clean` |

The revert rule is a heuristic on the command's verbs. It misses a revert made
by other means, and it can match a command that merely quotes one. The command
itself is never stored, only the label, and the label goes through the same
randomized response as everything else.

## How prompts are classified

Each prompt a person types is labelled on their machine, and only the label
is kept (after randomized response). Slash commands and system-made prompts
are skipped.

| Label | Rule today |
| --- | --- |
| `initial` | The first prompt since the session started, whatever it says |
| `correction` | Says the last result was wrong or unwanted ("no, that's wrong", "you broke it", "undo that") |
| `clarification` | Asks rather than directs ("why did you...?", ends in a question mark) |
| `refinement` | Builds on the last result ("also add...", "now rename...", "use X instead") |
| `unclassified` | None of these, such as "ok" or "looks good" |

A correction wins over a question, and both win over a refinement. These are
keyword heuristics for English prompts, so expect misses: a small local model
is planned to replace or back them. The prompt text is read only inside the
classifier and is never stored, logged or sent.

## Open questions

- **`p_truth` and k.** `0.75` in the example is a placeholder. Both need to be
  chosen together against the panel sizes the synthetic load generator models.
- **Linkability across days.** A rare `org` + `role` pair could make a
  device's records linkable from day to day even without an ID. k-suppression
  at query time covers reporting, but the collector may also need to drop or
  merge rare pairs on intake.
- **Event volume.** k-rr hides which label an event had, not how many events
  there were, so totals such as `tickets_worked` are exact. They may need
  bucketing or a separate count mechanism.
- **What counts as `initial`.** It means the first prompt of a session, not of
  a ticket. A session that moves between tickets undercounts it until ticket
  resolution can mark the boundary.
- **Cross tabs.** The schema can't answer "turns per ticket for bugs only". Is
  that worth a larger record?
