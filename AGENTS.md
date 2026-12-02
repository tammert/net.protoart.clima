# AGENTS.md — net.protoart.clima

Working rules for AI agents (and humans who enjoy that) on this repo.

## Process

1. **Discuss the design before writing code.** The owner decides naming and exposure; never implement off an assumption that a design was agreed.
2. **Every PR gets a fresh-eyes adversarial review before merge** — including docs and CI changes. The reviewer re-runs the battery on the exact head, verifies every numbered spec clause, posts the verdict as a PR comment, and it is read back from GitHub. A child agent's "approved" is a claim until the comment is fetched.
3. **The PR body is the contract**: numbered spec clauses, evidence, owner decisions recorded. Design change → amend body, re-gate the delta.
4. **Owner-only actions**: merge, version bump, store publish, forum replies (drafted in the owner's name, shown before posting). Never any of these without an explicit go.
5. Asks to the owner are a short TL;DR with options, recommended first. Proof goes in the PR, not the chat.

## Homey platform gotchas (each one cost a round-trip here)

- **Capability ids and flow-card ids are app-global.** All CUSTOM capabilities are brand-prefixed (`lg_defrost_active`, `mhi_tinp`, …). Standard sub-capabilities (`measure_temperature.*`) may be shared across drivers, but then have NO custom per-driver cards — publish validation rejects duplicate card ids ("multiple Flow card triggers with the id …"), which is why `measure_temperature.outside` has no changed-card.
- **Flow cards do not auto-generate.** A new capability without entries in `driver.flow.compose.json` has no flows. Homey *does* auto-FIRE cards whose id is exactly `<capability-id>_changed` / `_true` / `_false` (no `.trigger()` call needed) — but per the Flow docs, **condition cards need a `registerRunListener` to evaluate at all**, and trigger cards need one **when they take arguments** (it implements the dropdown filter). Every card in this app therefore has a listener (`baseDriver.ts` / brand `driver.ts`). Read-only capabilities still get `_is` condition cards (owner rule; `defrost_active` precedent) — read-only only rules out a `_set` action.
- **New capability checklist** (all brands touched): definition in `.homeycompose/capabilities/` · entry in each `driver.compose.json` capabilities list · flow card(s) · `migrateCapabilities` add-list for existing paired devices (stub call if the driver lacks one) · `insights: true` for custom capabilities you want graphed · icon under `assets/` · unit test for any derivation logic.
- **`app.json` is generated — never commit *changes* to it** (the file stays tracked; consumers regenerate). Validate regenerates it in place; `git checkout -- app.json` right after.
- **The battery is the authority**, run from repo root: `npx tsc --noEmit` → `npx homey app validate --level publish` → `npm test`. Editor lint firing dozens of TS2339 on `setCapabilityValue` etc. is bare-compiler noise (`@types/homey` runtime types) — ignore it, trust the battery.
- Ground truth lives in `json/*.json` (captured real device payloads). Prefer deriving from those over guessing API shapes.

## House rules (standards from the owner)

- Verify technical claims against current docs or a live probe in the same session; memory/training data are hypotheses. Never discard a mutating call's response — read its status before believing it applied.
- Simplest complete change wins; complexity needs a stated requirement. Prefer deleting machinery. Readability beats generality.
- Waiting on CI/external conditions: check at most every 60 s.
- A failed live run gets a short post-mortem in chat (what / root cause / fix) before the next retry.
