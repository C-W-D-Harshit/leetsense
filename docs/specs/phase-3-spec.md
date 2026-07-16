# Phase 3 Spec — Polish & Publish (v1.0)

**Status:** IN PROGRESS — LOCAL RELEASE CANDIDATE COMPLETE; EXTERNAL RELEASE GATES BLOCKED
**Depends on:** Phases 0, 1, 1.1, 2 (implemented; 1.1 and 2 carry pending live-verification debt — cleared inside this phase)
**Blocks:** store release. Java is explicitly skipped (deferred to phase 4, demand-gated).
**Reference docs:** `docs/specs/phase-2-verification.md` (pending rows, package numbers, provenance), `docs/specs/phase-1.1-verification.md`, `docs/05-roadmap-and-risks.md` (ship-time re-verification list, open decision 4)

---

## 1. Objective

Take the working Python + JS/TS + C++ extension from "implemented on my machine (Helium)" to **published v1.0 on the Chrome Web Store**: clear all live-verification debt on production Chrome, close the distribution decision, make the package store-compliant (identity, icons, licenses, privacy, reviewer notes), and ship.

No new features. Every code change in this phase is polish, compliance, or verification-driven fix.

## 2. Non-goals

- Java (phase 4, demand-gated), Ruff, CodeMirror, leetcode.cn, options UI beyond what this spec explicitly decides.
- Firefox/Edge ports.
- Any engine or protocol change not forced by a failing verification step.
- Marketing beyond the store listing itself.

## 3. Current state going in

- Earlier live evidence was gathered in **Helium (Chromium 150 fork)** and on a superseded C++ build. Production **Chrome stable** still needs the final confirmation pass in D4. Phase 3 could not connect to a production-Chrome browser, so no unavailable measurement is invented.
- The pre-phase package was 108.88 MB unpacked / **23.64 MB zipped**. The v1 release candidate keeps only the `offscreen` permission and no `storage`; C++ remains automatic and language-lazy. A later informational toolbar popup was added without settings or permissions and is included in the final package audit.
- Ship-time re-verification list in `docs/05-roadmap-and-risks.md` (LeetCode headers, Monaco version, basedpyright publishing status) is due now, by definition.

## 4. Decisions this phase closes

1. **Open decision 4 — single extension vs core + "C++ pack" split.** **Recommendation: single extension.** Evidence: the real store download is 23.64 MB zipped (clangd compresses 90 → ~20 MB), which is unremarkable for a store extension; the runtime cost is already language-lazy (clangd never loads without a C++ model); a split doubles listing/review/release surface and requires fragile cross-extension coordination. Ratify (or overturn with reasons) in the verification report; remove the risk-table caveat either way.
2. **Settings kill-switch (per-language toggles)?** **Recommendation: skip for v1.** Zero-settings is a feature: only one permission (`offscreen`), no `storage`, automatic behavior, cleanest possible review story. The low-RAM concern is mitigated by lazy boot + 5-minute teardown. Revisit only if P3-1's low-RAM QA produces evidence of real harm.
3. **Store identity:** name decided — **"LeetSense: VS Code-like IntelliSense for LeetCode"** (49 chars, under the 75-char CWS limit). Colon separator chosen over em dash/hyphen: it's the dominant top-tier convention (Grammarly:/Honey:/LastPass:), avoids colliding with the hyphen already in "VS Code-like", and Google has no official separator rule (only: ≤75 chars, no keyword stuffing). Trademark note: "…for LeetCode" follows the common descriptive fair-use pattern; fallback if ever challenged: "LeetSense: IntelliSense for LeetCode". Description copy + category (Developer Tools) finalized during listing prep.

## 5. Deliverables

| # | Deliverable | Definition |
|---|---|---|
| D1 | Verification records final + Chrome-stable measurements | phase 1.1/2 reports contain no PENDING rows; measurements Helium couldn't capture taken on Chrome stable |
| D2 | Ship-time facts re-verified + robustness sweep | headers/Monaco/basedpyright re-checked; console-noise and failure-path audit clean |
| D3 | Store-compliant package | manifest identity, icons, version 1.0.0, third-party notices, privacy policy, distribution decision executed |
| D4 | QA matrix passed | Chrome stable across OS + low-RAM + fresh-profile runs green |
| D5 | Store listing + submission | copy, screenshots, disclosures, reviewer notes submitted; review outcome tracked |
| D6 | Release engineering + docs closeout | v1.0.0 tag, CHANGELOG, user-facing README, all docs match shipped reality |

### Component requirements

#### D1 — Verification records + Chrome-stable measurements

- Audit `docs/specs/phase-1.1-verification.md` and
  `docs/specs/phase-2-verification.md`: retain proven prior live rows, mark any
  unavailable final-build check explicitly blocked, and preserve the JS
  quality-gate decision.
- Capture whatever Helium could not measure, in **Chrome stable's Task Manager** (it isolates extension workers where Helium showed `—`): clangd resident memory active/after-teardown, pyright resident memory (owed since phase 1), C++ post-warmup first-completion latency (< 1 s target from phase 2).
- Any discrepancy discovered while auditing is a stop-the-line bug fixed before proceeding — this phase's only feature work is verification-driven fixes.

#### D2 — Ship-time facts + robustness sweep

- Re-verify (per the standing list): leetcode.com problem-page headers (no CSP / no COOP-COEP), Monaco version + `lc-monaco` loader mechanism, `browser-basedpyright` still published/pinned version still current-ish.
- Robustness audit on the final build: zero console errors or warnings attributable to LeetSense in page/offscreen/SW during normal use; graceful no-op paths re-confirmed (CodeMirror kind, non-problem pages, extension reload orphaning, SW kill); no `web_accessible_resources` or permissions beyond what's used (manifest audit).
- Known-noise sweep: duplicate-suggestion behavior vs LeetCode's word completions (risk-table row) — observe on live problems, dedupe only if visibly bad.

#### D3 — Store-compliant package

- **Manifest identity:** final `name`, `description` (≤132 chars), `version: 1.0.0`, `homepage_url` (repo), real icon set (16/32/48/128 — replace WXT template icons; simple recognizable mark, no LeetCode trademark imitation).
- **Third-party notices:** `THIRD_PARTY_NOTICES.md` in the package covering: clangd/LLVM (Apache-2.0 WITH LLVM-exception — wasm binary + resource headers), browser-basedpyright (MIT, incl. its microbit-fork lineage notices as its license requires), TypeFox build-image scripts (MIT), any bundled npm runtime deps (`vscode-jsonrpc` etc.). Licenses of everything vendored verified by reading them, not assumed.
- **Privacy:** privacy policy document (hosted via repo/GitHub Pages URL): plain statement — all analysis is local, code never leaves the machine, no collection, no analytics, no remote calls. Fill CWS data-usage disclosures to match (no data collected).
- **Distribution decision executed** per §4.1 (single zip expected).
- Store zip built from a clean checkout; record final zip size + hash in the verification report.

#### D4 — QA matrix

| Environment | Checks |
|---|---|
| Chrome stable, macOS | full smoke: python + ts + cpp features, teardown, memory |
| Chrome stable, Windows | same smoke (path/worker differences are the risk) |
| Oldest claimed Chrome (`minimum_chrome_version` 116) or best available approximation | boot + one feature per language; adjust the floor if unverifiable |
| Low-RAM machine (8 GB) | C++ session usable; no tab/extension crash; teardown returns memory |
| Fresh profile, first install | cold-start UX: no errors, features arrive within expected boot times |

Record all in the verification report. Windows/low-RAM hardware unavailable → record as explicit ship-risk with rationale, don't silently skip.

#### D5 — Listing + submission

- Listing copy: what it does (real engines, fully local, free), what it does NOT do (no AI, no data leaves the machine), supported languages (Python3, JS/TS, C++), honest C++ memory note.
- Screenshots (1280×800): completions with types (python + cpp), hover docs, signature help, diagnostics squiggle — on real LeetCode problems. Small promo tile (440×280).
- Single-purpose statement: "adds local IntelliSense to LeetCode's code editor."
- **Reviewer notes** (the 90 MB wasm is the review risk): explain clangd.wasm + pyright worker provenance with the pinned digests/hashes already recorded in `docs/specs/phase-2-verification.md`; link the public build sources (TypeFox image, basedpyright npm); state no remote code, no obfuscation beyond standard bundling/minification.
- Submit; track review; fix-and-resubmit loop is in-scope for this phase until approved or hard-rejected (hard rejection → written analysis + plan, phase pauses).

#### D6 — Release engineering + docs closeout

- `CHANGELOG.md` (v1.0.0 — feature summary per language), user-facing `README.md` rewrite (install, features, screenshots, privacy, limitations incl. Java absence and free-tier framing), git tag `v1.0.0` on the submitted commit.
- Docs closeout: `docs/05-roadmap-and-risks.md` (this phase's rows + decisions closed, Java re-slotted as phase 4), `docs/01-overview.md` status, AGENTS.md status + index, phase 1.1/2 verification reports finalized (no PENDING rows remain anywhere).

## 6. Acceptance criteria (phase gate)

- [ ] Zero PENDING rows across all verification reports; Chrome-stable confirmation + measurements recorded (D1/D4).
- [x] Open decisions 2 (Java: deferred), 3 (Ruff: skipped for v1), and 4 (distribution) recorded as closed for v1.
- [x] Package audit: only `offscreen` permission; every vendored artifact hash matches provenance records; notices + privacy shipped in the package.
- [ ] QA matrix rows all green or explicitly risk-accepted in writing.
- [ ] Extension submitted to CWS; listing assets archived in the repo (`docs/store/`).
- [ ] v1.0.0 tagged; CHANGELOG + README shipped; docs match reality.

## 7. Risks

| Risk | Handling |
|---|---|
| CWS review flags the 90 MB wasm / binary content | Reviewer notes with full provenance chain (digests, public build image, hashes) prepared up front; resubmit loop in-scope |
| Production Chrome behaves differently from Helium (where prior live evidence was gathered) | That's what D4's Chrome-stable smoke exists for; treat any delta as a bug, not an environment quirk |
| Helium-only memory numbers were optimistic | Real Chrome Task Manager measurements before listing copy claims anything |
| LeetCode header/Monaco drift since 2026-07-14 archive check | D2 re-verification; graceful no-op already the failure mode |
| Store name collision ("LeetSense" taken) | Check early in D5; fallback names decided then, manifest rename is trivial |
| Windows/low-RAM hardware unavailable | Explicit written ship-risk, not a silent skip |

## 8. Estimated shape

Code changes ≈ small (icons, manifest fields, notices file, verification-driven fixes only). The phase's weight is verification hours, asset production (icons/screenshots/copy), and the CWS review cycle (days-to-weeks of calendar time; plan the resubmit loop).
