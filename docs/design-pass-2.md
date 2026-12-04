# Design pass 2 — what is left, and the order the skills run in

Pass 1 (`docs/design-pass.md`, findings in `docs/design-audit.md`) closed structure, consistency and
perf: measure capped, heading band removed, tree overflow fixed, type/radius ladders gated by
`tests/design-scale.test.ts`, contrast swept over 24 combinations, CLS 0.00 on the built app,
Lighthouse 100/100/100.

This pass is therefore **not** a re-run of pass 1. It starts from a fresh measurement of today's app
(`localhost:5173`, dev build, `nordico`, 1440×900 and 390×844, both appearances) and targets the three
things pass 1 left: **hierarchy inside the frame**, **one honest character gesture**, and **the
craft layer** (spacing, motion, copy, a11y regressions). No palette, no re-brand, no skeleton change —
D2/D5/D6/D7/D10 stand.

---

## 1. Evidence measured today

> **P0 has run, and P1 has started.** `docs/design-audit-2.md` is the authoritative defect list
> (A1–A11, ranked, with the probe that produced each number, plus the decisions taken at the
> re-rank). The table below is the pre-P0 scan that scoped this document; where the two disagree, the
> audit wins.
>
> Shipped so far: **A1** (arrow-key tree — tab stops before the note body **79 → 16**) and **A7**
> (`label-content-name-mismatch`, 4 nodes → 0). **A2 was dropped as deliberate** at the re-rank.
> **A3** was re-scoped to the phone layout (one document at a time, floating bottom bar) and is the
> next piece of P1; its title-scale half is still blocked on a decision.

| # | Finding | Measurement | Why it is the next thing |
|---|---------|-------------|--------------------------|
| **F1** | **`label-content-name-mismatch` still fails (4 nodes)** — pass 1 marked A7 fixed | visible text `"Project 19"` (name + count, no separator) vs `aria-label="Project 1 9: Show contents…"`. Lighthouse a11y stays **100** because the rule is weight-0, so the regression is invisible in the score | a cheap fix inside the component P1 is already rewriting; also proves the pass-1 gate was read from the score, not the rule list |
| **F2** | **The sidebar is an undifferentiated wall** | **26 note rows + 6 folder rows at 30px each, one type size (13.5px), zero grouping**; order is alphabetical, so the list reads `Note 1, 11, 13, 15 … Note 3, 31` | the densest surface in the product has no hierarchy, no recency, no visual anchor. Highest-leverage UX change available |
| **F3** | **Two titles compete, 50px apart** | inline title **29.6px/650**, doc `h1` **24.8px/650** — in the seeded note they carry the same string | the eye has no single entry point on mobile, where both are visible in the first viewport |
| **F4** | **`--color-page` equals `--color-bg` in every light appearance** | dark: page `rgb(6,9,14)` vs bg `rgb(29,33,38)`; light: page **`rgb(240,246,254)` == bg**. Code: `page = dark ? surface(canvas,-0.05,…) : canvas` (`src/lib/theme.ts:324`) | DESIGN §2 states page is *never* equal to `--color-bg`. It is a **doc/code disagreement**, not a measured visual defect: the sidebar paints `bg-2`, so a step exists on screen. One of the two must change |
| **F5** | **Settings is the largest and least composed surface** | dialog **860×660**, last control ends **413px** above the bottom; 6-item nav in a 200px column | the surface with the most room and the least hierarchy; every future settings screen inherits it |
| **F6** | **The tab strip is 82 % dead** | `.tabbar` **1188px**, tabs total **206.5px**; right side holds three unlabeled 28px glyph buttons | the widest band on screen carries almost no information |
| **F7** | **Spacing has no ladder (P4b/A11, still open)** | padding declarations: `6px×23, 2px×19, 8px×16, 4px×12, 10px×11, 12px×8, 24px×4, 16px×4, 1px×3, 40px×2, 32px×2` — 11 distinct values | the last unratified scale; without it every new surface re-litigates 2px vs 4px |
| **F8** | **The frame's controls are icon-only and quiet** | 3 unlabeled glyph buttons in the tab strip; **90 focusables** with Settings open, 81 at rest | density is fine; the *absence of a primary path* is not |

Healthy, do not regress: measure **576px ≈ 72 ch** at 1440 (`--measure: 36rem`); tree
`clientWidth == scrollWidth` (239/239); mono is on counts, dates and the doc margin (**94 mono nodes**
on the page); body text **rgb(231,235,241) at weight 450**; 10 distinct computed type sizes on screen;
`prefers-reduced-motion` collapses to 0.01ms globally; Lighthouse accessibility/BP/SEO **100**.
Screenshots: `.shots/pass2-01-landing-1440.png`, `pass2-02-mobile-390.png`,
`pass2-03-light-1440.png`, `pass2-04-settings-light.png`. Probe: `.shots/pass2-probe.js`.

**Not measured here, by rule:** CLS/TBT/LCP. Pass 1 proved that dev-server perf numbers measure the
toolchain, not the product (A4). Any perf claim in this pass comes from a built preview under
`lighthouse-stabilize`, or is not made.

---

## 2. The order, and why each step lowers the cost of the next

1. **Baseline before edits** — otherwise you are redesigning a document, not the app.
2. **Hierarchy before surface** — F2/F5/F6 change box counts and heights; every later measurement
   (contrast, motion, spacing) is invalid on a moving frame.
3. **Consistency before character** — `bolder`/`quieter` are multipliers; on an inconsistent sheet
   they multiply inconsistency.
4. **Character before motion** — `animate` amplifies the hierarchy that exists. Animating an
   unresolved hierarchy animates confusion.
5. **Copy and edge cases before polish** — `clarify`/`harden` change strings and box heights; `polish`
   run earlier is thrown away.
6. **Contrast claims last, and only from audit JSON** — tokens are final only after P2.
7. **Gates sequential, never batched** — this repo has produced false "clean" runs from interleaved
   output before.

---

## 3. Pipeline

| Phase | Skills, in order | Closes | Output | Gate before the next phase |
|-------|------------------|--------|--------|----------------------------|
| **P0 Baseline** | `verify-measurement-scripts` (probe hygiene) → `critique` → `audit` | — | `docs/design-audit-2.md` — A1–A11, ranked, re-rankable by you | every number reproducible from `.shots/p0-probe.js`, whose 10 assertions must all PASS before a number is cited |
| **P1 Frame hierarchy** | `distill` → `adapt` → `clarify` | **F1, F2, F3, F5, F6** | sidebar with grouping and a recency signal; one title, not two; Settings composed to its content; tab strip that carries its actions | `label-content-name-mismatch` **0 nodes**; one `h1`-scale title in the viewport at 390/1440; focusables/screen **down**; `file-list` still no overflow |
| **P2 Consistency** | `normalize` → `extract` *(only if ≥3 real duplications)* | **F4, F7** | spacing ladder ratified in `design-scale.test.ts`; DESIGN §2 amended or the light page stepped | 0 raw px paddings outside the ladder; light/dark page-vs-chrome step asserted in `tests/theme.test.ts` |
| **P3 Character** | `quieter` (chrome) → `bolder` (one gesture) → `colorize` *(state semantics only)* | the "instrument frame" claim | one accent gesture per screen, traceable to a DESIGN clause | every change cites a clause; any new colour pair read from Lighthouse JSON, never hand-computed |
| **P4 Motion** | `animate` | instant state changes on the surfaces P1 touched | one duration/easing set (already `--motion-fast/base/slow`) | 100% of new transitions have a reduced-motion path; no layout animated |
| **P5 Human factors** | `harden` → `onboard` *(if the empty state opens)* | long names, 251 tags, offline, sync error, sort default | tests per hardening item; strings in `src/i18n/en.ts` | a test per item; i18n coverage |
| **P6 Polish & ship** | `polish` → `a11y-contrast-precise` → `verify-built-assets` → `lighthouse-stabilize` → `seo-wiring-check` *(public pages only)* → `opencode-diff-scan` | — | final pass + deploy evidence | sequential gate (§5), `git status --short` reported |

Conditional, triggered by a finding rather than by the calendar: `stacking-context-check` (only if P1
changes layering), `selector-cycle` (only if P1 ships a compact selector), `ssr-smoke-test` (only if a
component must be measured without a browser), `optimize` (only if a gate shows a regression),
`delight` (only if P4 leaves room), `atomic-batch-edit` (every multi-file CSS/TSX batch in P1–P3).

---

## 4. Phase detail

**P1 is the pass.** Everything else is smaller. Three decisions inside it:

- *The sidebar needs a second axis.* 26 identical 30px rows is not a list, it is a texture. Grouping
  (folders first, then recency buckets, or a sticky "recent" band) and a default sort that survives
  numbers (`Note 2` before `Note 10`) are the two levers. `distill` removes the always-rendered
  "Actions for …" button per row first — it is the largest invisible cost at 26+ rows.
- *One title.* Either the inline title becomes the page's `h1` and the markdown `h1` demotes, or the
  inline title loses a step. Deciding this is `adapt`'s job; leaving both at 650/29.6 and 650/24.8 is
  the only wrong answer.
- *Settings composition.* 413px of dead space is not "air", it is an unranked page. `distill` +
  `clarify` (facts row already exists) settle it; do not grow the dialog.

**P2 resolves F4 explicitly.** Either amend DESIGN §2 to say the step lives between `page` and the
painted chrome (`bg-2`), or lift the light page toward white and let the sidebar keep the canvas. The
second costs one line in `derivePalette` plus a light-mode assertion; the first costs one paragraph.
Both are cheap — the expensive option is leaving the doc contradicting the code.

**P3 is one gesture, not a theme.** The frame is already monochrome by rule. The gesture must be the
product's differentiator (presence, metered usage, document version), not decoration — D4 and D9 are
settled, so this is about making what shipped *legible*, not adding a signal.

---

## 5. Gate protocol (per phase, strictly sequential)

`npm run test:unit` → repeat the touched spec 10× → `npm run lint` → `npm run build` → literal
`grep -F` on the built CSS/JS with `PASS=n FAIL=n` counters → stale-reference grep → HTTP probe of the
dev server → screenshot at 1440 and 390 in both appearances. Read each result before starting the
next; if output is compacted, re-run with explicit counters.

Numbers that must be re-measured, never carried over: measure (72 ch), tree overflow (239/239),
focusables per screen, axe violations, Lighthouse category scores, and the light/dark page step.

---

## 6. Skill inventory — all 46

**Core for this pass (14):** `critique`, `audit`, `distill`, `adapt`, `normalize`, `extract`,
`quieter`, `bolder`, `colorize`, `animate`, `clarify`, `harden`, `polish`, `a11y-contrast-precise`.

**Technique (4):** `atomic-batch-edit`, `verify-measurement-scripts`, `lighthouse-stabilize`,
`stacking-context-check`.

**Amend, do not rewrite (2):** `design-direction` (DESIGN.md exists; F4 needs one clause changed),
`frontend-design` (reference library of moves, not a phase).

**Conditional on findings (8):** `selector-cycle`, `ssr-smoke-test`, `optimize`, `delight`, `onboard`,
`seo-wiring-check`, `opencode-diff-scan`, `verify-built-assets` (runs in P6 by default).

**Out of scope (18):** `teach-impeccable` (its output already exists as `docs/design-directions.md`),
`mvp-slice-validation` (product is live), `polite-style-write` (no host page styles borrowed),
`seam-test-coordinate-contracts`, `e2e-process-spawn-testing`, `graceful-shutdown-pattern`,
`macos-app-uninstall`, `macos-launchd-app-lifecycle`, `ca-trust-audit`, `movable-dates`, `find-skills`,
`oh-my-opencode-slim`, `opencode-deep-scan`, `opencode-security-scan`, `opencode-triage`,
`opencode-validation`, `opencode-track-findings`, `opencode-fix-finding`.

---

## 7. Effort and kill criteria

P0 0.5h · P1 4h · P2 2h · P3 2h · P4 1.5h · P5 2h · P6 1.5h — **≈13.5h**, with P0–P1 returnable
before any CSS moves.

Stop and re-decide (do not push through) if:

1. P1's sidebar work needs a data change (new sort field, server-side ordering) → that is a product
   ticket, not a design pass; ship the visual grouping first.
2. P2 needs more than ~8 new spacing tokens → the token system, not the CSS, is the problem.
3. P3 needs a second accent gesture on one screen to "work" → the direction is wrong, not the
   magnitude.
4. A gate cannot run in this environment → fix the measurement, never substitute an estimate.
5. Any finding turns out to be a deliberate decision (as A13/A15 did in pass 1) → write it down in
   DESIGN.md and drop it, rather than re-fixing it next pass.
