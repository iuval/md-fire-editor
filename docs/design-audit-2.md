# Design audit 2 — P0 (critique + audit, merged and deduped)

The pipeline this feeds is `docs/design-pass-2.md`; the stance it is measured against is `DESIGN.md`.
This file is the defect list. **No application code was changed to produce it.** The P0 gate is that
this list is re-ranked by you before P1 starts.

## Method and provenance

| Source | What it gives | Limits |
|--------|---------------|--------|
| `.shots/p0-probe.js` v3b — computed-style/geometry/contrast sweep, run in the live page | every px, ratio and count below | one design (`nordico`), one build (dev server) |
| 10 assertions inside the probe (`checks`) | PASS/FAIL per claim, so a number cannot be reported without its precondition | assertions are only as good as their selectors |
| Chrome DevTools MCP `lighthouse_audit` (desktop, navigation) | a11y **100**, best-practices **100**, SEO **100**, agentic **100**; 2 failing audits | excludes performance |
| `evaluate_script` tab-order and focusable enumeration | the 79-tab-stop finding | DOM order, not a real key-by-key walk |
| Static read of `src/index.css` (4,893 lines), `src/lib/theme.ts`, `src/components/*` | token fallbacks, spacing distribution, shadow/elevation inventory | counts declarations, not rendered importance |
| Screenshots: `p0-mobile-light.png`, `p0-settings-appearance-light.png`, `p0-settings-usage-light.png`, `p0-menu-note-light.png`, plus pass-2's dark set | composition, hierarchy | one viewport each |

**Not measured, by rule:** CLS/TBT/LCP. Pass 1 established that dev-server perf numbers measure the
toolchain (finding A4 there). Any perf claim in this pass comes from a built preview under
`lighthouse-stabilize`, or is not made.

### The harness had to be fixed three times before any number was trusted

`verify-measurement-scripts` exists because a probe that is not smoke-tested reports confident
nonsense. Three of its failure modes appeared in this session, all found by the probe's own output:

1. **Stale viewport.** The pass-1 incident (77 ch/line instead of 142 because the tab was still
   390px). Every measurement is now paired with `window.__expectWidth`, and the probe refuses to
   report when the viewport does not match.
2. **Appearance read from `matchMedia`.** The probe reported `appearance: "dark"` while the page was
   painting the light palette, because the app honours a **stored** preference over the OS. The
   painted appearance is now derived from the page's own luminance.
3. **Translucent backgrounds read as opaque.** The folder row paints `rgba(0,0,0,0.05)`; taking it at
   face value produced a phantom **1.14:1 contrast failure**. Backgrounds are now composited down the
   ancestor chain. After the fix the sweep of 88 (light) / 100 (dark) text nodes reports **0
   failures**, which matches Lighthouse.

A fourth candidate was a false positive of the *check*, not the app: "one title, not two" counted the
note's own content `h1`s. It now only fires when the inline title and the first heading carry the same
string.

---

## Decisions taken at the re-rank (2026-12-03)

| # | Decision | Consequence |
|---|----------|-------------|
| **A1** | **Arrow-key tree** (user: "i like the arrows"), and **Space starts editing the title** | the tree is one roving tab stop: arrows move, Right/Left open and close, Enter opens, Space opens + selects the title, Shift+F10 / context-menu key reaches the row's own menu. The per-row "Actions" buttons leave the tab order (`tabindex="-1"`) but stay mouse-reachable. **Shipped.** |
| **A2** | **No change — deliberate** (the flat, identically-named list is how the *test* notes are written, not a design defect) | dropped from the list. The 30px row and the `name` sort stay as they are; A1 removes the cost that mattered (the tab stops), and no grouping is added. |
| **A3** | **Mobile is one document at a time**: no tab strip on a phone, and a floating bottom bar manages the open documents (previous / next / **search** / new / count / menu), the way Obsidian mobile does | replaces the "two competing titles" reading of A3. The title question is now a *separate* open question (see below), not a mobile-layout one. **Shipped:** `MobileBar.tsx`, 14 tests, Lighthouse mobile a11y **100** with 0 failing audits. Search reads titles always and bodies only where one is loaded — a body lives in its own document, so reading all of them would be one read per note. |

---

## Anti-patterns verdict

**Pass — this does not read as AI-generated.** Checked against the `frontend-design` DON'T list:

- **Palette**: no violet-gradient brand, no purple-on-white SaaS look. Colour is *derived* from two
  user seeds across 12 designs; the banned `#6f5ce0` survives only as a pre-JS fallback token (A10).
- **No gradient text, no glassmorphism.** One `backdrop-filter` (a row-fade mask, functional); three
  gradients, all functional (mask, canvas dot grid, dialog scrim).
- **No identical card grid on the primary surface.** The editor is a page, not a dashboard.
- **Typography**: Inter at 450/650 with mono for machine facts — a *justified* choice (offline PWA,
  self-hosted, one 48 kB woff2) rather than the default `font-family: Inter` reflex.

**One near-miss, and it is on the surface that carries the product's differentiator**: Settings ▸
Usage opens with a 28px hero number (`$0.00`) + a `PREPAID` pill, then an 8-card grid of equal-weight
metrics. That is the "hero metric layout + identical cards" tell, in the one place a stranger is
supposed to understand what this product *is*.

---

## Overall impression

The document is genuinely good: 72 characters, weight 450, mono facts in the margin, a hairline frame
that never competes with the prose. The frame is the problem — not because it is ugly, but because it
is **flat**: 26 rows of identical texture, 4 equally-weighted create buttons, a 1,188px tab strip
holding 206px of tabs, and a keyboard path that costs 79 Tab presses to reach the text.

The single biggest opportunity: **the sidebar is the product's front door and it has no threshold.**
Everything else on this list is smaller than that.

## What is working (do not regress)

- **The measure.** `--measure: 36rem` → **576px = 72 ch** at 1440; 44 ch at 390. Asserted, not assumed.
- **The margin as the one gesture.** `v1` + date in mono at x=1128, 94px wide, container-query hidden
  when the pane is narrower than measure + margin. It is the only place the app looks authored.
- **Contrast, for real.** 0 of 88 (light) and 0 of 100 (dark) visible text nodes below their WCAG
  threshold; body 16.99:1; border 1.35:1 (light) / 1.97:1 (dark) against the page.
- **Focus discipline.** 13 `:focus-visible` rules, `inert` support used, background marked inert behind
  modals, live region (`role="status"`) for sync that is never painted.
- **Reduced motion is a swap, not an omission.** Global collapse to 0.01ms; the two layout-animating
  transitions (sidebar collapse, progress bars) are the documented exceptions in DESIGN §6b.
- **No horizontal scroll** at 1440 or 390; tree `scrollWidth == clientWidth` (239/239).
- **Elevation is luminance.** 16 `box-shadow` declarations, 11 of them inset hairlines; 5 real
  elevation shadows, all on menus/dialogs.

---

## Ranked findings

### Blockers — the frame fights the reader

**A1 · 79 Tab presses to reach the note body.** Every tree row contributes **two** tab stops (the row
and its always-rendered "Actions for …" button): 26 notes + 6 folders + header + footer + tab strip =
**79** focusable elements before `textbox "Note body"`. Keyboard users cannot reach the document
without abandoning Tab.
*Evidence:* focusable enumeration, `editorIndex = 79` of 80.
**Fixed in P1:** the tree is `role="tree"` with a roving tab stop and arrow navigation, so it costs
**one** stop whatever its length. Re-measured on the same workspace: **16 stops before the note body
(was 79)**, 17 focusables in total (was 80), 48 treeitems in one stop. 13 new tests in
`tests/sidebar-tree-keys.test.tsx`; full unit suite 857/857.

**A2 · The sidebar has no threshold.** 26 note rows + 6 folder rows, all **30px** tall, all
**13.5px**, no grouping, no recency signal, no section rule. Order is `name` by default, so the list
reads `Note 1, Note 11, Note 13 … Note 3, Note 31` — the sort is stable and useless at the same time.
*Evidence:* `rowHeights: [30]`, `rowFontSize: 13.5px`, first eight labels, `DEFAULT_SORT = 'name'`.
**Dropped at the re-rank — not a defect.** The identical names and the alphabetical order are how the
seed notes are written, not a decision the design makes. Recorded here so the next pass does not
re-file it: grouping, recency bands and a numeric-aware sort are **out of scope** unless asked for.

**A3 · Two titles, and on a phone they are the same size.** **Decided (2026-12-04): not a
defect.** The inline title is the note's title; a `#` heading in the body is the writer's content,
and the app does not second-guess it. Recorded in DESIGN §3 (`doc-title`). Original finding: Inline title **29.6px/650** vs doc `h1`
**24.8px/650** at 1440 — a 4.8px difference, 50px apart. At 390 the inline title drops to **25.6px**,
i.e. **0.8px** from the `h1`. In the seeded note they also carry the same string ("Note 48"), so the
first viewport of a phone shows the title twice at the same size.
*Evidence:* `titles.inlineSize / h1Size` at 1440 and 392; `p0-mobile-light.png`.
**Re-scoped at the re-rank:** the phone answer is *one document at a time*, with the tab strip
replaced by a floating bottom bar (see the decision table). The **title-scale question is still
open** and is now tracked on its own — the mobile change removes one of the two titles from a phone's
first viewport, but a desktop pane still shows 29.6px above a 24.8px content `h1`.

### High — the system is declared but not painted

**A4 · The light appearance has no page/chrome step.** **Fixed (2026-12-04)** — the light page is
now `PAGE_STEP` (0.03 L) whiter than the chrome; where the canvas has no room above it (white
canvases, and every dark design mirrored to light) the chrome steps down instead. Page/bg is
**1.08–1.10** across all 12 light palettes (was 1.00), hairline on page **1.45–1.52** (was 1.35);
asserted per preset in `tests/theme.test.ts`. DESIGN §2 already said "whiter in light ones"; the
code now agrees. Original finding: `--color-page` and `--color-bg` are the **same
value** (`rgb(240,246,254)`, ratio **1.00**) in every light design, because `derivePalette` returns
`page = canvas` when `appearance === 'light'` (`src/lib/theme.ts:324`). Dark keeps the step (page
`rgb(11,15,20)` vs bg `rgb(22,26,32)`, ratio 1.10). On screen the step survives only because the
sidebar paints `bg-2` (1.10:1), and the hairline is weaker in light (**1.35:1** vs **1.97:1**).
DESIGN §2 states the page is "never equal to `--color-bg`" — the doc and the code disagree.
*Evidence:* token equality, `contrast.pageVsChromeToken = 1`, `borderOnPage` light 1.35 / dark 1.97.
*Fix in **P2**: either amend §2 or lift the light page; either way `tests/theme.test.ts` gains a
light-mode assertion, because today only the dark direction is tested.*

**A5 · The tab strip is 82% dead.** `.tabbar` is **1,188px** wide; the tabs occupy **206.5px**. The
remaining ~980px holds three unlabeled 28px glyph buttons pinned right, so the widest band on screen
carries almost no information and no hierarchy.
*Evidence:* `chrome.tabbarWidth / tabsWidth`.
**Closed — option B, with the actions pinned.** The bar still spans the pane, because the pane's
actions (split right, split down, close) must sit at a fixed, predictable right edge — a control that
moves with the tab beside it is one you have to look for. What changed is that the bar now paints
nothing: no tint, only the hairline that frames the top of the page. The tab keeps its own surface and
still flows into the page over that line, and the `+` stays with the tabs instead of drifting to the
far edge. Measured at 1440 with one tab: `background: none`, hairline at y=33 spanning the pane, tab
at x 246–439, `+` at 443, actions at 1376–1434 against a pane edge of 1440.

Correction to the finding as filed: **one tab per pane is this app's normal state**, not its worst
case — `selectNote` replaces the active tab rather than adding one (`src/AppTree.tsx:528`). So the
band was permanent, and "wait until six tabs are open" was never going to happen.

**A6 · Settings is the largest surface and the least composed.** **Fixed (2026-12-04)** — the
dialog is hung from the top and sized to its section (min 320px, the nav's own height; max 660px),
so switching tabs moves only the bottom edge. Theme cards are 40px frame rows (swatch + name) instead
of 301×109 tiles. Measured at 1280: Account 320px tall with 111px under its last control (was
413px); Appearance 477px with **no scroll** (was 236px of overflow); Order 372, Agents 578, Usage at
the 660 cap. Vault's 229px is the nav's own height, not an empty panel. Original finding: Dialog **860×660**; on the Account
tab the last control ends **413px** above the bottom edge. The Appearance tab overflows: content
**837px** inside a **601px** panel (**236px** of scroll), because each of the 12 theme cards is
**301×109px** — 109px of card to convey two swatches and a name, at an 8px gap.
*Evidence:* dialog rect, `.settings-content` clientHeight/scrollHeight, `.theme-card` rect. (Pass 1
recorded 891px into 603px for 12 cards of ~300×118; those numbers no longer hold — the panel was
re-measured for this list.) *Fix in **P1** (Account composition) and **P3** (card density).*

### Medium

**A7 · `label-content-name-mismatch`, 4 nodes — and the pass-1 gate could not see it.** The folder
row's visible text is `"Project 19"` (name + count, no separator) while its `aria-label` is
`"Project 1 9: Show contents…"`. The accessible name inserts a space the visible text does not have,
so axe fails the rule. Lighthouse still reports **accessibility 100** because the rule is
weight-0 — which is exactly why pass 1 recorded A7 as fixed after reading the score instead of the
rule list.
*Evidence:* Lighthouse failing-audit nodes; DOM `textContent` vs `aria-label`.
**Fixed in P1:** the visible text now carries the separator the name already had (a whitespace-only
text node between the name, the tag chip and the count — it paints nothing in a flex row, so the
layout is unchanged). Re-audited: the Lighthouse **rule list** no longer contains the failure (was 4
nodes), and the sidebar screenshot is pixel-identical. The lesson stands: the pass-1 gate read the
category score, which is weight-0 for this rule.

**A8 · Spacing still has no ladder (P4b/A11, carried over).** **Fixed (2026-12-04)** — ladder
ratified as 1 (hairline) / 2 / 4 / 6 / 8 / 12 / 16 / 24 / 32 / 40 across padding, margin and gap; 41
declarations moved (every `10px` to 12, `20px`/`28px` to 24); gated in `tests/design-scale.test.ts`.
Original finding: Padding declarations: `6px ×23`,
`2px ×19`, `8px ×16`, `4px ×12`, `10px ×11`, `12px ×8`, `24px ×4`, `16px ×4`, `1px ×3`, `40px ×2`,
`32px ×2` — **11 distinct values**, with 2/4/6 doing nearly the same job.
*Evidence:* declaration count from `src/index.css`. *Fix in **P2** (`normalize`).*

**A9 · The differentiator is invisible at rest.** With one user, the screen is indistinguishable from
a local editor: presence exists only as carets while someone else types, and the meter lives in
Settings ▸ Usage. D4 and D9 settled *where* those live; what is left unsolved is that the product's
one claim no editor can copy — live collaboration plus metered prepaid usage — has no persistent,
honest surface. This is a **product-difference** finding, not a bug; P3 owns it and must resolve it
inside the settled decisions, not by re-opening them.
*Evidence:* no presence/meter element on the working surface; `docs/design-directions.md` D4/D9.

### Low

**A10 · The pre-JS accent fallback is the banned violet.** `:root` carries `--color-accent: #6f5ce0`
(the Obsidian accent that D-restriction 4 forbids) while the default design's accent is `#7fa0c9`. The
app repaints on mount, so this only shows before hydration or if JS fails — but the fallback should be
the shipped design's seeds, not the competitor's colour.
*Evidence:* `src/index.css:230`, `DEFAULT_PRESET_ID = 'nordico'`.
**Fixed (2026-12-04):** all six accent fallbacks (`accent`, `accent-ink`, `accent-solid`, light and
dark, in both `:root` and the `@property` initial values) are now `nordico` as `resolvePalette`
derives it. `tests/theme.test.ts` re-derives them and fails if the sheet drifts. The brand mark's
purple is a separate asset and was left alone.

**A11 · The sidebar resizer is 6×900px.** Exempt as a splitter (`role="separator"` territory) and fine
for a mouse; on touch it is a 6px target. Noted, not recommended for change unless the drawer gets a
resize gesture.

**A12 · The tree had no label column (found 2026-12-04, on a real workspace).** The audit's seed
data was a flat list, so it never showed this: a folder row spent 37px (chevron + folder glyph +
two gaps) before its name, a note row spent none, and a canvas spent 14px on its inline glyph. So
at depth 0 names started at **x=14 / 28 / 51** depending on kind, and a note *inside* a folder
started at **x=26**, left of its own parent's name (51). Note rows were also **30px** against the
folder's **32px** (DESIGN §4), because the padding comment said "7px" and the value said 6px.
**Fixed:** the folder glyph is gone (the chevron already says "this opens", and §4 allows identity,
one fact, one action); a note row carries an empty chevron-wide `.file-mark` slot, in which a canvas
or shared glyph hangs instead of pushing the title; `.file-item` is `min-height: 32px` (44px on
touch). Measured at 1280 on 40 rows: one column per depth (**32 / 44**), every row **32px**; at 390
the drawer rows are **44px** on one column. Test in `tests/sidebar.test.tsx` ("starts every name at
one depth on the same column").

---

## Discarded before ranking (so nobody re-opens them)

- **"Hard-coded colours" (75 hexes in `index.css`).** They are `@property initial-value` declarations
  (how registered custom properties work) and `light-dark()` canvas-palette tokens. Not a theming
  defect. The only genuine hard-coded palettes are the two seed lists in `ColorField.tsx`, which are
  *data* — the swatches a user picks from.
- **Transitions animating `width` / `margin-left`.** Sidebar collapse and progress bars, explicitly
  allowed by DESIGN §6b with the reason written in the sheet.
- **16 `box-shadow` declarations.** 11 are inset hairlines (the documented elevation mechanism); 5 are
  real elevation on menus and dialogs.
- **`color-contrast`.** 0 failures across 188 swept text nodes in both appearances; Lighthouse 100.
- **Touch targets.** 0 focusable targets below 24px once the splitter is excluded; tree rows are 42px
  on a phone.
- **`aria-live` appears once.** It is `role="status"` (implicit live region) in `SyncAnnouncer`, which
  is the correct mechanism.
- **Breadcrumb and `TAGS` label are sans, not mono.** DESIGN §3 forbids mono on navigation. Correct as
  built; pass 1 already recorded this.
- **The repeating `h1` inside the note body.** It is the reader's own content. A3 is about the *title
  pair*, not about content headings.

---

## Phase mapping (what P1–P6 consume)

| Phase | Findings | Gate that proves it |
|-------|----------|---------------------|
| P1 frame hierarchy | **A1, A2, A3, A5, A6, A7** | tab stops before the editor **≤ 25** (from 79); `label-content-name-mismatch` **0 nodes** in the Lighthouse rule list; one title scale in the viewport at 390 and 1440; tab strip carries its actions without a 980px void; Settings has no >150px dead band |
| P2 consistency | **A4, A8, A10** | light page/bg step asserted in `tests/theme.test.ts`; ≤8 spacing values in the ladder; `--color-accent` fallback equals the default preset's accent |
| P3 character | **A9** | one persistent, honest differentiator surface; every change cites a DESIGN clause; new colour pairs read from audit JSON |
| P4 motion | — | reduced-motion parity on everything P1–P3 touched |
| P5 human factors | edge cases opened by P1 | a test per hardening item |
| P6 ship | — | sequential gate, then `git status --short` |

## Still open

Nothing from A1–A12 except **A9** (the differentiator surface, P3) and **A11** (the 6px resizer,
noted, not recommended).

**A13 · Every primary button was an accent fill (fixed 2026-12-04).** Found on Settings ▸ Vault's
*Export everything*, but the cause was the base `.btn`, so all 15 primary buttons broke DESIGN §2,
§4 and §9.4. `.btn` is now ink: text colour, 600 weight, a hairline at 62 % of the text colour,
`bg-3` on hover; `.btn.ghost` keeps the plain border hairline at 500. `--color-accent-solid` now
only paints the quota bar.
