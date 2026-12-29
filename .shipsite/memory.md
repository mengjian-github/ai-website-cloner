# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-26 · 消除双锚点，统一联系页和手机导航的字号 — owner's words: "消除双锚点，统一联系页和手机导航的字号" — why: The operator wants the duplicate anchor fixed and the contact page and mobile nav type sizes brought onto one scale. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-18 · Preserve Free anonymous local ZIP export and Batch/Studio plans with separate online entitlement checks. — why: Owner kept paid plans but changed implementation; project files must never enter billing. (from run_de23739c-822-design)

## Open issues
_(none yet)_

## Lessons
- 2026-12-29 · Payment events (checkout_started, purchase, refund) must be written only by the Worker's server path with evs_ ids; the public events route rejects those names. — why: check_backend failed the build when checkout and the page shared one evt_ writer, which let a page spoof payment analytics. (from run_965e0005-20f)
