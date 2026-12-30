# Notes for the LLM reviewer

The reviewer ([biwbass/llm-reviewer](https://github.com/biwbass/llm-reviewer))
reads this file from the base branch.

## How this repo works

- A proof of concept for privacy-preserving telemetry on AI coding agents.
  `plugins/census-telemetry/` is a Claude Code mod; `schema/` and `docs/`
  define the one daily rollup a device sends.
- The principles in the README are the requirements: opt-in only,
  classification on the device, randomized response on the device, daily
  rollups, no user or ticket IDs, and k-anonymous reporting.
- Early PoC: the mod handles consent and preview only. Capture and sending
  aren't built yet, so their absence isn't a bug.

## The reviewer's own workflow

- `.github/workflows/llm-review.yml` calls a reusable workflow in
  `biwbass/llm-reviewer`, which isn't in this repo.
- It needs no `secrets:` block: the router key is in the
  runner's environment, and the review App's key comes from OpenBao at run
  time, for which the caller grants `id-token: write`.
- It already skips drafts and PRs from forks.
- `main` requires its "LLM review" check, which fails only on a change
  request; admins can override.

## What's worth a comment

- Anything that would send prompt text, user IDs, ticket IDs or other
  identifying data off the device, or collect anything before opt-in.
- `/telemetry off` not taking effect at once, or not dropping what's
  buffered.
- A change to `schema/daily-rollup.schema.json` without the matching change
  in `docs/rollup-schema.md`, or the reverse.
