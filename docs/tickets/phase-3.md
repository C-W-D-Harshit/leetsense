# Phase 3 Implementation Tickets — Polish & Publish (v1.0)

**Spec:** `docs/specs/phase-3-spec.md`
**Status:** BLOCKED ON PRODUCTION-CHROME QA, PUBLIC POLICY URL, SCREENSHOTS, AND CWS SUBMISSION

P3-1 and P3-2 first (any failure is a stop-the-line fix). P3-3 can run in parallel with them. P3-4 needs the final package from P3-3. P3-5 needs P3-1–P3-4. P3-6 closes.

## P3-1 — Finalize verification records + Chrome-stable measurements

**Status:** BLOCKED — production Chrome was not exposed to the implementation session; rows are explicitly marked BLOCKED rather than PENDING/PARTIAL.

- Audit the existing 1.1 and 2 live evidence in
  `docs/specs/phase-1.1-verification.md` and
  `docs/specs/phase-2-verification.md`; retain proven rows, mark unavailable
  final-build checks explicitly blocked, and keep the JS quality-gate decision.
- Capture what Helium could not, in Chrome stable Task Manager (isolates extension workers where Helium showed `—`): clangd resident memory active/post-teardown, pyright resident memory (owed since phase 1), C++ post-warmup first-completion latency (< 1 s target).
- Any discrepancy found while auditing = bug; fix before proceeding (only verification-driven fixes allowed this phase).

**Gate:** both verification reports final with no open rows; all measurements numeric.

## P3-2 — Ship-time facts + robustness sweep

**Status:** PARTIAL — package/static checks and basedpyright publishing check pass; live headers, Monaco, console, failure-path, and duplicate-suggestion checks are blocked.

- Re-verify the standing list: leetcode.com problem-page headers (no CSP/COOP/COEP), Monaco version + `lc-monaco` loader unchanged, `browser-basedpyright` still published.
- Console audit: zero LeetSense-attributable errors/warnings in page, offscreen, SW during normal use across all three languages.
- Failure-path re-confirmation: CodeMirror kind no-op, non-problem pages, extension reload orphaning, SW kill mid-session.
- Manifest audit: only `offscreen` permission; no stray `web_accessible_resources`; content-script matches minimal.
- Duplicate-suggestion observation vs LeetCode's word completions; dedupe only if visibly bad.

**Gate:** all facts re-verified and recorded; console clean; manifest minimal.

## P3-3 — Store-compliant package

**Status:** LOCAL COMPLETE — final clean-checkout confirmation waits for a submitted commit; `leetsense.dev` and `/privacy` must resolve publicly before submission.

- Manifest identity: final name — decided: "LeetSense: VS Code-like IntelliSense for LeetCode" (see spec §4.3) — ≤132-char description, `version: 1.0.0`, `homepage_url`.
- Icons: DONE 2026-07-16 — user-provided set installed at `public/icon/{16,24,32,48,96,128}.png` (96 derived from 128), template `wxt.svg` removed, build verified picking up all six sizes. The original 128px artwork is archived and the package's 128px icon now has the CWS-required 16px transparent margin around 96px artwork.
- `THIRD_PARTY_NOTICES.md` in the package: clangd/LLVM (Apache-2.0 WITH LLVM-exception — wasm + resource-header pack), browser-basedpyright (MIT + fork-lineage notices), TypeFox scripts (MIT), bundled npm deps (`vscode-jsonrpc`, …). Read every license, don't assume.
- Privacy policy (hosted URL, e.g. GitHub Pages/repo): fully local analysis, no collection, no analytics, no remote calls; CWS data-usage disclosures drafted to match.
- Execute distribution decision (spec §4.1 — single extension unless overturned in writing; close open decision 4 in `docs/05-roadmap-and-risks.md`).
- Clean-checkout store zip; record size + SHA-256 in the verification report.

**Gate:** store zip builds reproducibly with identity/notices/policy in place; open decision 4 closed.

## P3-4 — QA matrix

**Status:** BLOCKED — no production Chrome or Windows/8 GB test environment is available. Risks are recorded, not silently accepted.

- Chrome stable macOS: full smoke (python + ts + cpp features, teardown, memory).
- Chrome stable Windows: same smoke.
- Chrome 116-era floor validation (or best approximation; raise `minimum_chrome_version` if unverifiable).
- Low-RAM (8 GB) machine: C++ usable, no crash, teardown returns memory.
- Fresh profile first-install: cold-start clean, features arrive within expected boot times.
- Unavailable hardware → explicit written ship-risk in the report, never a silent skip.

**Gate:** every matrix row green or risk-accepted in writing.

## P3-5 — Listing + submission

**Status:** PREPARED / BLOCKED — copy, disclosures, reviewer notes, promo tile, and shot list are archived; real screenshots, public URLs, dashboard upload, and review are blocked.

- Check store name availability first; finalize identity.
- Listing copy: real engines, fully local, free; no AI; supported languages; honest C++ memory note. Single-purpose statement: "adds local IntelliSense to LeetCode's code editor."
- Assets: 1280×800 screenshots (typed completions python/cpp, hover, signature help, diagnostics squiggle — real problems), 440×280 promo tile. Archive everything in `docs/store/`.
- Reviewer notes: clangd.wasm + pyright provenance (digests/hashes from `docs/specs/phase-2-verification.md`), public build sources, no-remote-code statement.
- Complete data-usage disclosures; submit; track review; run the fix-and-resubmit loop until approved (hard rejection → written analysis + plan, phase pauses).

**Gate:** submission accepted into review with complete disclosures; review outcome tracked to resolution.

## P3-6 — Release engineering + docs closeout

**Status:** PARTIAL — version, changelog, README, and docs are prepared. The tag is intentionally withheld until the submitted commit exists.

- `CHANGELOG.md` v1.0.0; user-facing `README.md` rewrite (install, features + screenshots, privacy, limitations incl. no Java); git tag `v1.0.0` on the submitted commit.
- Docs closeout: `docs/05-roadmap-and-risks.md` (phase rows + open decisions 2/3/4 closed for v1; Java re-slotted phase 4), `docs/01-overview.md` status, AGENTS.md status + index.

**Gate:** every acceptance criterion in spec §6 checked; repo tagged; docs match shipped reality.
