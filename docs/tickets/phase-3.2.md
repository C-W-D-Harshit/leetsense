# Phase 3.2 Implementation Tickets — C++ Responsiveness & Engine Resilience

**Spec:** `docs/specs/phase-3.2-spec.md`
**Status:** IMPLEMENTATION COMPLETE EXCEPT P3.2-7 ARTIFACT METRIC AND LIVE CHROME QA

Order: P3.2-1 first (resilience is the priority and P3.2-2, P3.2-6, P3.2-7, P3.2-8, and P3.2-9 build on its lifecycle/recovery seams). P3.2-3 and P3.2-4 are independent of -1/-2/-6/-7/-8/-9; P3.2-4 should land after P3.2-3 so its latency numbers include the flag effect. P3.2-6 and P3.2-7 are independent of each other and of -3/-4. P3.2-8's UI work is independent, while its restart states depend on -1/-7. P3.2-9 spans the landed lifecycle seams without changing behavior. P3.2-5 remains the feature closeout; P3.2-10 packages that accepted state for GitHub distribution and P3.2-11 corrects its release-note source. No ticket changes the extension manifest or permissions; only lifecycle control, internal heap frames, and the additive validated status push extend protocols.

## P3.2-1 — Engine hang watchdog + cooldown reboot budget (spec F1, F2 / D1)

**Status:** IMPLEMENTED — automated gate green; packaged live gate pending

- `lib/engines/shared/engine-backend.ts`:
  - Count consecutive feature-request timeout-rejections per backend; **2 consecutive** with no intervening successful feature response synthesize a crash through the existing `handleCrash` flow (dispose → reboot → re-open session docs). Any successful feature response resets the counter. Sync notifications never count.
  - Replace `rebootUsed: boolean` with a `lastAutoRebootAt` cooldown: automatic reboot allowed if none in the last 5 minutes; inside the cooldown, set `fatalError` (current behavior). `teardown()` resets both, as it resets `fatalError` today.
  - Console line on detection: `[LeetSense] <language> engine unresponsive — restarting`.
- `lib/engines/cpp/clangd-client.ts` + `lib/engines/python/pyright-client.ts`: feature-request timeout 30 s → 15 s. Timeout rejections must be distinguishable (error message or marker) so the backend counts only timeouts, not ordinary engine errors. Boot/initialize/warmup timeouts unchanged.
- Vitest (fake client, per spec D1 — only these behaviors, no redundant contract tests):
  - two consecutive timeouts → one reboot, open docs re-opened;
  - success between timeouts resets the counter;
  - second incident inside cooldown → fatal, no reboot loop;
  - incident after cooldown expiry → reboots again;
  - sync-only traffic never triggers the watchdog.

**Gate:** new tests green; existing backend/engine-host tests pass unchanged; `npm run test:clangd` passes.

## P3.2-2 — Idle-death root-cause repro (spec F3 / D2)

**Status:** IMPLEMENTED — live idle-death repro pending

- Add the minimal missing log lines: engine-host port connect/disconnect with live session count (offscreen creation and engine boot are already visible via existing lines).
- Packaged-build live repro: C++ problem open → features confirmed → tab idle ≥ 6 min (tab stays open) → type. Record: which log line fires (hang watchdog vs port disconnect vs fresh offscreen boot), latest clangd heap sample (near 2 GiB confirms F8), whether recovery lands, and time-to-recovery (spec N3).
- If it does not reproduce, record the attempt (idle duration, environment) in the verification report; the watchdog ships regardless.

**Gate:** N3 evidence recorded naming the failing layer, or a documented non-repro; recovery works when the failure occurs.

## P3.2-3 — Smaller clangd completion orders (spec F4, F5 / D3)

**Status:** IMPLEMENTED — browserless Sema gate and measurements green; packaged live gate pending

- `lib/engines/cpp/clangd-host.worker.ts` `callMain`: `['--log=error', '--limit-results=100', '--completion-style=bundled', '--pch-storage=memory']`.
- `lib/engines/cpp/clangd-client.ts` initialize: remove `documentationFormat` from `completionItem` capabilities (hover's `contentFormat` untouched). If `--completion-style=bundled` changes completion-item shape in a way `mapCompletionItem` mishandles, fix the mapper.
- Protocol untouched: `MAX_COMPLETION_ITEMS` validator ceiling and client `.slice()` stay. Pyright untouched.
- Measure N2 (serialized completion payload bytes for one `std::` request, before/after) and contribute the after-values for N1/N5.

**Gate:** `npm run test:clangd` green with new flags; Sema gate (`std::vector<int> v; v.` real members) passes; N2 recorded; boot (N5) no regression.

## P3.2-4 — Prelude audit (spec F6 / D4)

**Status:** COMPLETE — measured trim missed the 100 ms decision threshold; full prelude retained

- Inventory `lib/engines/cpp/prelude.ts` headers against real LeetCode solution needs (judge signatures, common idioms).
- Trim only headers that are both rarely needed and measurably costly; re-measure `std::` latency (N1) with the trimmed set.
- **Decision rule from spec:** < 100 ms improvement → keep the full header set and record the measurement; correctness of `#include`-free user code outranks a marginal latency win.
- Re-run the phase 2 Sema quality gate and the four C++ feature checks either way.

**Gate:** decision recorded with numbers; Sema gate and four C++ features pass on the packaged build.

Decision: retain all 21 headers. Removing `tuple`, `bitset`, `array`, `limits`, and `memory` changed the `std::` median from 102 ms to 108 ms and the vector median from 101 ms to 84 ms, well below the 100 ms removal threshold and with a 1699 ms cold vector outlier.

## P3.2-6 — Idle offscreen close + transparent recreation (spec F7 / D6)

**Status:** IMPLEMENTED — unit gates green; packaged Task Manager check pending

- Expose backend live/booting state and a lifecycle callback so the engine host can decide true idle across Python and C++.
- With zero ports: piggyback on the existing five-minute backend teardown, then debounce briefly and send `OFFSCREEN_IDLE_CANDIDATE`. If no backend ever booted, apply one five-minute zero-port grace (not a second timer stacked on a backend timer).
- Background handling uses an explicit fresh probe: on a candidate signal, send `OFFSCREEN_IDLE_PROBE` to the current offscreen host; call `browser.offscreen.closeDocument()` only for a current `{ idle: true }` reply.
- Verify current routing: JS/TS-only pages do not create an engine port/offscreen document; retain coverage for a port that disconnects before first sync.
- Confirm bridge recovery: close → new tab/request uses `ENSURE_OFFSCREEN`; a close/new-port race loses at most one request, the single automatic reconnect may run, and a subsequent `getPort()` action always retries even after that budget is spent.
- Vitest (fake ports/clients/runtime): idle signal fires only at true idle; background re-verifies before closing; close → new tab → recreation → features work; close/new-port race degrades at most one request.

**Gate:** packaged build loses its offscreen Task Manager row within ~6 min of the last LeetCode tab closing, then recreates and passes all four features on reopen; no manifest/permission change.

## P3.2-7 — clangd memory-ceiling planned restart (spec F8 / D7)

**Status:** PARTIAL — restart policy/tests complete; production used-heap signal blocked by pinned artifact

- `lib/engines/cpp/clangd-host.worker.ts`: verify the vendored module's heap handle, sample its byte length every ~30 s, and post an internal heap frame to `ClangdClient`.
- Pin a named 1.25 GiB threshold with a comment documenting the 2 GiB shared-wasm cap. Crossing it schedules one planned restart and logs `[LeetSense] cpp engine memory <N> MB — scheduled restart`.
- Refactor the existing recovery implementation so both failure recovery and planned recovery use dispose → reboot → re-open documents. Planned recovery waits for zero in-flight features and drained sync queues.
- Keep planned recovery outside P3.2-1's five-minute failure cooldown. Apply a separate 10-minute minimum interval and ignore repeated over-threshold samples inside it. Pyright remains unchanged.
- Vitest (fake client heap reports): threshold crossing schedules exactly one restart; restart waits for in-flight requests; documents re-open after restart; a second crossing inside the rate limit does not restart; planned restart does not touch the hang-cooldown budget.

Artifact inspection result: `clangd.js` initializes shared wasm memory at 2 GiB with a 4 GiB maximum, so `HEAPU8.length` is capacity and is already above 1.25 GiB at boot. The wasm module's 87 exports provide `malloc` and `stackAlloc`, but no allocator-used query. Do not enable a false production threshold. A rebuilt/upstream artifact must expose used allocator bytes before the worker sampling bullet can close.

**Gate:** synthetic tests green; packaged-build threshold trip (temporarily lowered only for the live test, restored before commit) drops memory and immediately restores completions, hover, signature help, and diagnostics.

## P3.2-8 — LSP lifecycle status indicator (spec F9 / D8; GitHub issue #3)

**Status:** IMPLEMENTED — automated gates green; packaged theme/restart screenshots pending

- Make `LanguageEngineBackend` authoritative for `starting`, `ready`, `restarting`, `unavailable`, and `off`; include concise details for restart cause and fatal errors. Keep a fresh or restarted session on `starting` until its first live-document diagnostics frame has been sent, and send diagnostics before `ready`. Compare against the latest accepted sync target, including pending/in-flight syncs. Gate late attaches on their own initial diagnostics even if the shared backend is warm, and make the hook hold Ready until it has accepted diagnostics for its current (including debounced) model version.
- Add the validated additive `{ type: 'STATUS', language, state, detail? }` push across protocol → engine host Port → isolated bridge → MAIN hook, parallel to diagnostics.
- Render plain-DOM status text immediately to the right of LeetCode's `Saved` label, inheriting the existing status cluster's spacing, typography, and theme colors. Add no badge chrome. Keep `role="status"`, `aria-live="polite"`, and unavailable detail in `title`. Show optimistic Starting on first engine sync; backend states override it.
- Keep starting/ready/restarting/unavailable visible until the next lifecycle transition. Remove only on `off`, unsupported/JavaScript/TypeScript language activation, editor teardown, or cleanup.
- Reuse editor/model/discovery/cleanup paths so model swaps, language changes, navigation, idle teardown, CodeMirror fallback, and extension reload cannot leave a stale or wrongly attached indicator. Treat `(model, backend language)` as activation identity so a warm model swap or same-model Python↔C++ change synchronously resets readiness and sends a fresh sync. Add no new discovery loop.
- Anchor the mount to LeetCode's actual save-state text (`Saved`, saving, or restored-local copy), insert immediately after that node, and use only a scoped active-editor-shell observer to survive replacement of the save-status subtree. Disconnect it on `off` and cleanup.
- Vitest: backend emits the correct boot→diagnostics→ready, hang-restart, planned-restart, fatal, and teardown sequences; pending/in-flight sync and page-debounce interleavings cannot unlock on stale diagnostics; late attach is gated independently; same-model language switches and warm model swaps are new activations; STATUS validator accepts valid frames and rejects malformed/oversized states/details; the status mount ignores competing caption clusters, selects the actual save-state node, preserves immediate sibling order, reattaches persistent states after a scoped subtree replacement, and cleans up.

**Gate:** every issue #3 acceptance criterion passes live on the packaged build; capture dark/light screenshots for the listing refresh. Verification report close-links issue #3 and a GitHub comment summarizes evidence, but the issue remains open for user QA closure.

## P3.2-9 — Structured performance and lifecycle logging (spec F10 / D9)

**Status:** IMPLEMENTED — automated privacy gate green; packaged capture pending

- Add one tiny shared logger with a stable `[LeetSense][perf] <event>` prefix and structured metadata; no storage/network transport.
- Instrument backend boot/status/recovery/teardown, feature and sync duration/outcome, clangd heap samples/threshold decisions, engine-host port counts, bridge disconnect/reconnect decisions, and background offscreen ensure/probe/close/recreate.
- Use debug for per-feature/per-sync hot-path lines and info/warn/error for lifecycle/failure. Do not stringify feature payloads or responses just to log them.
- Privacy gate: no user code/text, feature contents, diagnostic messages, page URL, or stable tab/session identifier. Tests assert representative log metadata stays content-free.

**Gate:** an automated logger test and packaged-build console capture cover the lifecycle; ordinary feature latency shows no measurable logging regression.

## P3.2-10 — Tag-driven GitHub Release package (spec F11 / D10)

**Status:** IMPLEMENTED — unit/static gates green; first approved tag is the live workflow gate

- Add a strict release-tag guard shared with the canonical release-version reader. Only `vX.Y.Z` exactly matching `package.json` and the root lockfile entries may proceed; malformed/mismatched tags fail before dependency installation or publishing.
- Add `.github/workflows/release.yml`, triggered by pushed `v*.*.*` tags, with Node 24, Deno 2.7.14, `npm ci`, `npm run check`, and `npm run zip`.
- Generate a SHA-256 sidecar for `.output/leetsense-X.Y.Z-chrome.zip`, then create a GitHub Release with the existing tag, generated notes, the ZIP, and checksum. Do not create tags, clobber existing assets, publish a package registry artifact, or upload to CWS.
- Pin every workflow action to an exact commit, limit permissions to `contents: write`, serialize by tag without cancellation, and use only the workflow-provided token.
- Update README release instructions, changelog, and the Phase 3.2 verification report to distinguish local ZIPs, GitHub Release assets, and the still-manual Chrome Web Store submission.
- Vitest: exact tag accepted; malformed or mismatched tag rejected. Static workflow gate: YAML parses and required trigger/permissions/gates/release safeguards are present.

**Gate:** unit/static checks and the full local release suite pass. The first approved pushed tag creates downloadable ZIP/checksum assets and is recorded as the live workflow gate.

## P3.2-11 — Curated GitHub Release notes (spec F12 / D11)

**Status:** IN PROGRESS

- Add a version-section extractor for `CHANGELOG.md`; reject missing,
  duplicated, or empty exact-version sections.
- Generate `.output/release-notes.md` before publication and replace
  `--generate-notes` with `--notes-file`.
- Correct the existing v1.2.0 release body through GitHub without changing its
  tag or assets.
- Vitest: exact section extracted without the next release; missing/duplicate
  version fails; workflow uses `--notes-file` and not generated notes.

**Gate:** the live v1.2.0 page contains the curated release description and the
workflow static/unit suite is green.

## P3.2-5 — Measurement + verification closeout (spec §5, §6 / D5)

**Status:** IN PROGRESS — automated evidence recorded; production-Chrome live rows pending

- Record N1–N10 before/after in `docs/specs/phase-3.2-verification.md` (baseline = the 2026-07-18 profiling session numbers in spec §3). N7 records offscreen disappearance/recreation; N8 records the planned restart, memory drop, and feature continuity; N9 records every issue #3 lifecycle state and both themes; N10 records a privacy-safe structured console capture.
- Re-run the packaged-build regression set: Python four features, C++ four features, JS/TS diagnostics, language switching, crash/reboot, extension reload. Verify fresh install/page load/language switch keep Starting visible through the initial analysis, publish diagnostics before Ready beside `Saved`, show Restarting during recovery and Unavailable with detail on fatal failure, and leave no stale indicator after navigation/reload.
- Update docs that state the crash policy (once-ever reboot → 5-minute cooldown), the docs index, and the `CLAUDE.md`/`AGENTS.md` status lines.
- Close-link issue #3 from `docs/specs/phase-3.2-verification.md` and comment the completed evidence on the issue; do not close it before user live-QA approval.

**Gate:** every acceptance criterion in spec §6 checked; docs match shipped reality, including any architecture text that implies the offscreen document is permanently resident.
