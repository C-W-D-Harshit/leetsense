# Phase 3.2 Spec — C++ Responsiveness & Engine Resilience

**Status:** approved 2026-07-18; implementation in progress (Addenda 1–4 incorporated)
**Depends on:** Phase 3.1 implemented (linear stdio, streaming wasm, quiescent discovery, lazy Pyright, ping-free requests)
**Blocks:** nothing (phase 3 external gates proceed independently; the QA matrix should be re-run after this phase lands)
**Reference docs:** `docs/specs/phase-3.1-spec.md`, `docs/specs/phase-3.1-verification.md`, `docs/03-architecture.md`

---

## 1. Objective

Two problems surfaced by the 2026-07-18 live profiling session (Helium/Chromium, unpacked `.output/chrome-mv3`, v1.1.0):

1. **Silent permanent feature death after long idle.** After ~6 minutes of not touching a C++ problem tab, completions/hover/signature stop returning — no popup 22 s after trigger, no console errors, no crash line, no reboot line. The engine chain has a crash-recovery path (`onAbort` → `handleCrash` → single reboot + doc re-open) but **no hang-recovery path**: a wedged engine answers nothing, the 30 s engine request timeout exceeds the hook's 10 s timeout, and providers swallow errors into empty results, so the failure is invisible and permanent.
2. **C++ completion latency ~0.9–1.7 s steady-state, dominated by clangd compute.** The same session's offscreen CPU profile shows LeetSense worker JS self-time ≈ 5 ms per completion (Minor GC tops bottom-up at 4.8 ms); the wall time lives inside clangd's wasm threads ranking and serializing large, documentation-bearing candidate sets against a ~20-header prelude preamble. Phase 3.1 fixed the plumbing; this phase shrinks the orders we give the engine.
3. **The offscreen container is immortal after first use.** Language backends tear down after five idle minutes, but `entrypoints/offscreen/` remains resident until browser or extension restart even when no LeetCode tabs remain.
4. **clangd memory ratchets while the shipped allocator metric is incomplete.** Live process readings grew 618 MB → 1.6 GB in one session and reached 2.7 GB in a longer observation. The original hypothesis treated the module's 2 GiB shared-memory reservation as a hard cap. Artifact inspection during implementation found a 2 GiB initial shared linear memory with a 4 GiB declared maximum; `HEAPU8.length` reports that reservation, not committed/used heap. Allocation pressure remains a leading silent-wedge hypothesis, but a preventive threshold must use a real used-byte signal. D1 remains the backstop.
5. **Engine lifecycle is invisible in the editor.** Fresh boot, language switching, watchdog recovery, and planned memory restart all create seconds with no IntelliSense and no user-facing explanation. Phase 3.2 adds more healthy restart states, making issue #3's status UI necessary rather than optional polish.
6. **Runtime evidence is fragmented.** Existing ready/crash lines do not show request/sync latency, outcomes, heap samples, reconnects, or offscreen close/recreate decisions, so future regressions require another instrumented profiling build.
7. **Release ZIPs exist only on the build machine.** The deterministic Chrome archive has no tag-driven GitHub Release path, so users and testers cannot download the exact package from the repository and release publication is a manual, unaudited handoff.
8. **Generated GitHub notes omit the actual release work.** The first v1.2.0
   workflow run published the correct assets, but `--generate-notes` reduced
   the body to two historical pull requests and no useful v1.2.0 description.

Phase 3.2 is done when a wedged engine self-recovers within the bound in §5 and the completion-latency measurements record the flag/capability/prelude effect (win or honestly-measured floor).

## 2. Non-goals

- Incremental LSP document sync — unchanged phase 3.1 non-goal; the revisit trigger (profiling showing sync cost matters) did **not** fire: sync is not in the hot path.
- Replacing or supplementing clangd (tree-sitter fallback tier, curated STL metadata). Research §4 stands: clangd-in-wasm is the only semantic C++ engine; the fallback is a product downgrade.
- Protocol shape changes beyond one background↔offscreen lifecycle control exchange, internal worker↔client heap frames, and one additive validated `STATUS` push; manifest changes; new permissions.
- Boot-time work — measured healthy (4042 ms cold / 2030 ms with wasm code cache engaged; streaming path confirmed working).

## 3. Findings baseline (what this spec fixes)

| # | Location | Problem | Class |
|---|---|---|---|
| F1 | `lib/engines/shared/engine-backend.ts` | Recovery only via `onCrash` (`onAbort`). A hung engine — no crash, requests never resolve — is undetectable: every feature request times out at 30 s, the hook already returned empty at 10 s, and nothing reboots. Observed live: post-idle, all features silently dead ≥22 s with zero console output. | Resilience |
| F2 | `lib/engines/shared/engine-backend.ts` `rebootUsed` | Reboot budget is once per backend lifetime. Even with hang detection, one recovery exhausts it; the next incident is fatal until a full teardown. | Resilience |
| F3 | Root cause of the idle death unconfirmed | Hang is the leading hypothesis (fits: no port errors, bridge reconnect is per-request, memory resident at 1.6 GB, wasm memory reservation is 2 GiB). Offscreen-document death is the alternative (fits: ready line would go to a new console the old DevTools window can't see). Current logging cannot distinguish them. | Diagnosability |
| F4 | `lib/engines/cpp/clangd-host.worker.ts` `callMain` | clangd runs with only `--log=error`: no explicit `--limit-results`, no `--completion-style`, no `--pch-storage=memory`. | Latency |
| F5 | `lib/engines/cpp/clangd-client.ts` initialize capabilities | `completionItem.documentationFormat` requests per-item documentation, so clangd renders and serializes docs for every candidate on every keystroke; the client accepts up to `MAX_COMPLETION_ITEMS` (2,000). Docs are redundant with hover. | Latency + payload |
| F6 | `lib/engines/cpp/prelude.ts` | Prelude includes ~20+ STL headers; every completion ranks candidates from the full symbol surface. Phase 0 measured a header-free warm completion at 10 ms — the header surface, not the engine core, is the cost. | Latency |
| F7 | `entrypoints/offscreen/` + `entrypoints/background.ts` | The offscreen document is created on first engine demand but never closes. Backend idle teardown releases workers, not the resident container process. | Lifecycle + memory |
| F8 | `lib/engines/cpp/clangd-host.worker.ts` | clangd process memory grows monotonically (618 MB → 1.6 GB; 2.7 GB observation). The vendored glue initializes a 2 GiB shared buffer with a 4 GiB maximum. Its exported byte length is capacity, not live allocation, and the wasm exports contain `malloc`/`stackAlloc` but no allocator-usage query. Allocation pressure may still explain the silent post-idle wedge, but the proposed `HEAPU8.length` sample cannot prove it. | Resilience + memory |
| F9 | `LanguageEngineBackend` → Monaco hook | Backend lifecycle transitions are known offscreen but never reach the editor. Users cannot distinguish boot/restart/fatal states from a broken extension. | UX + diagnosability |
| F10 | Cross-context runtime logs | Performance and lifecycle evidence is incomplete and inconsistently formatted; request stalls and lifecycle races cannot be reconstructed from ordinary console output. | Observability |
| F11 | Release distribution | `npm run zip` creates a deterministic local archive, but no GitHub Actions workflow validates an exact semver tag, runs the complete release gates, or publishes the ZIP and checksum as GitHub Release assets. | Release engineering |
| F12 | GitHub Release notes | GitHub-generated notes describe merged PR history, not the curated version section in `CHANGELOG.md`; v1.2.0 shipped with no useful summary of its resilience, status, performance, or lifecycle work. | Release communication |

Baseline numbers (2026-07-18 session): steady-state `std::` completion 1152/1122/866 ms; `v.` member completion 921/1659/926 ms; diagnostics 1175/937/920 ms; completion during CPU recording 3550 ms.

## 4. Deliverables

| # | Deliverable | Definition |
|---|---|---|
| D1 | Engine hang watchdog with bounded reboot | Consecutive engine-level feature-request timeouts are treated as a crash; recovery reuses the existing crash path (dispose → reboot → re-open session docs); the reboot budget becomes cooldown-based instead of once-ever |
| D2 | Idle-death root-cause confirmation | Instrumentation + live repro that names the failing layer (engine hang vs offscreen death vs other) with log evidence recorded in D5 |
| D3 | Reduced clangd completion workload | Explicit `--limit-results` and `--completion-style=bundled` and `--pch-storage=memory`; per-item completion documentation dropped from the requested capabilities |
| D4 | Prelude audit | Prelude header set justified or trimmed against LeetCode solution needs, with the Sema quality gate re-run |
| D5 | Verification report `docs/specs/phase-3.2-verification.md` | Before/after for every metric in §5; recovery evidence; regression evidence |
| D6 | Idle offscreen close + transparent recreation | After every backend is down and no engine ports remain, the offscreen host asks the background to close it; the background re-probes current host idleness before closing; the existing ensure/reconnect path recreates it on demand |
| D7 | clangd memory-ceiling planned restart | Shared planned-restart policy is implemented and tested (quiescence, document re-open, independent 10-minute limit, no D1 cooldown consumption); production sampling remains gated on a truthful used-heap signal from a rebuilt/upstream clangd artifact |
| D8 | LSP lifecycle status indicator (GitHub issue #3) | Backend-authored status pushes drive accessible native-style status text beside LeetCode's `Saved` label for Python/C++; startup/restart/failure is visible and lifecycle cleanup leaves no stale UI |
| D9 | Structured performance/lifecycle logs | Privacy-safe console events cover engine/status/recovery, feature and sync timing/outcome, heap samples, port/reconnect activity, and offscreen lifecycle decisions without logging user code or response contents |
| D10 | Tag-driven GitHub Release package | An exact `vX.Y.Z` tag matching `package.json` runs the complete release gates and publishes the deterministic Chrome ZIP plus its SHA-256 checksum as GitHub Release assets |
| D11 | Curated GitHub Release notes | The workflow extracts the exact tagged version section from `CHANGELOG.md`, fails closed if it is absent, and publishes it as the release body; the already-published v1.2.0 body is corrected manually |

### Component requirements

#### D1 — Hang watchdog (F1, F2)

- Detection lives in `LanguageEngineBackend` (shared — protects Pyright too, at zero extra cost): a feature request that rejects with the client's request-timeout error counts as a hang signal; **two consecutive** timeout-rejections with no intervening successful feature response trigger recovery. Successful responses (and diagnostics pushes tied to a sync) reset the counter. Sync notifications don't count (no response cycle).
- Recovery path: exactly the existing `handleCrash` flow — dispose the client, clear `clientPromise`, blank diagnostics, reboot, re-open every open session document. The watchdog synthesizes the crash; it does not duplicate the recovery logic.
- Reboot budget (replaces `rebootUsed: boolean`): allow an automatic reboot if none happened within the last **5 minutes** (`lastAutoRebootAt` timestamp); a hang/crash inside the cooldown sets `fatalError` as today. Teardown still resets everything. This keeps the original policy's intent (no reboot loops) while surviving more than one incident per browsing session.
- Log one console line on detection (`[LeetSense] <language> engine unresponsive — restarting`) and keep the existing ready line, so the D2 evidence and future field debugging are readable.
- Timeout alignment: the clangd/pyright client feature-request timeout drops from 30 s to **15 s** so detection costs at most ~30 s of dead air before the reboot starts. Boot, initialize, and warmup keep their existing generous timeouts.
- Unit tests (backend, fake client): two consecutive timeouts → one reboot + doc re-open; success between timeouts resets the counter; second incident inside cooldown → fatal; after cooldown → reboots again; sync-only traffic never triggers it.

#### D2 — Root-cause confirmation (F3)

- Add the minimal durable log lines needed to distinguish the hypotheses (engine-host port connect/disconnect with session count; backend hang detection from D1; offscreen document creation already visible via boot lines).
- Live repro on the packaged build: open a C++ problem, confirm features, leave the tab idle ≥ 6 minutes (do not close it), then type. Record which log line fires, the latest clangd heap sample, and whether recovery lands. If the sample is near the 2 GiB cap, record F8 as the confirmed root cause. One repro naming the layer is sufficient; if the repro does not reproduce, record that with the idle duration attempted — the watchdog ships regardless.

#### D3 — Smaller completion orders (F4, F5)

- `callMain` args: `['--log=error', '--limit-results=100', '--completion-style=bundled', '--pch-storage=memory']`. Note: 100 is clangd's documented default limit — set it explicitly so the bound is pinned and visible; the measured win is expected to come from the documentation and bundling changes, and the measurement (§5 N2) reports what actually moved.
- `clangd-client.ts` initialize: remove `documentationFormat` from `completionItem` capabilities so clangd omits per-item documentation. Hover documentation is untouched (separate capability). Monaco's suggest-detail pane loses per-item docs for C++ — an accepted trade; hover remains one keystroke away.
- Protocol unchanged: `MAX_COMPLETION_ITEMS` stays 2,000 as a validator ceiling; the client-side `.slice()` remains as belt-and-braces.
- Pyright is untouched by D3 (its completions are not the measured problem).
- `npm run test:clangd` must pass with the new flags; if `--completion-style=bundled` changes item shapes in a way the mapper mishandles, fix the mapper, not the flag.

#### D4 — Prelude audit (F6)

- Inventory `CPP_PRELUDE` headers against what LeetCode solutions actually reference (judge signatures use `vector`, `string`, `unordered_map`, `queue`, `stack`, `TreeNode`/`ListNode` prelude types, etc.).
- Remove only headers that are both rarely needed and measurably costly; measure `std::` completion latency with the trimmed set (§5 N1). If trimming buys < 100 ms, keep the full set and record that — user-facing "header not found on `#include`-free code" regressions are worse than 100 ms.
- The Sema quality gate from phase 2 re-runs either way: `std::vector<int> v; v.` must return real members; the four C++ features must pass on the packaged build.

#### D6 — Idle offscreen close (F7)

- True idle means zero connected engine ports and zero live or booting clients across every language backend. The host exposes current backend activity rather than inferring it from stale port counts.
- When the last port closes while a backend is live, reuse the backend's existing five-minute idle teardown. The last backend teardown schedules only a short debounce before proposing offscreen close; do not stack a second long timer on the engine timer.
- If an offscreen document is created but no client ever boots, wait the same five-minute grace with zero ports, then propose close. Current routing creates the offscreen host only for Python/C++ traffic (JS/TS stays MAIN-world), but the unbooted race remains possible if a port disconnects before its first sync.
- The offscreen host sends an `OFFSCREEN_IDLE_CANDIDATE` control message. The background does not trust that stale signal: it sends a fresh `OFFSCREEN_IDLE_PROBE` request to the live offscreen host and calls `offscreen.closeDocument()` only when the reply still reports true idle.
- A port arriving before the probe is handled vetoes close. A port arriving after the true reply may lose one in-flight request when close wins; the bridge's disconnect path performs its one automatic reconnect, and `getPort()` remains available on every later action even after that automatic attempt is spent, so the bridge cannot stay wedged.

#### D7 — clangd memory-ceiling planned restart (F8)

- The intended worker signal is used allocator/committed bytes sampled every ~30 seconds with a cheap read; do not call browser memory-measurement APIs in the request hot path.
- A named **1.25 GiB used-memory** threshold schedules a planned restart. The constant records the original 2 GiB-ceiling hypothesis and leaves substantial headroom before the artifact's verified 4 GiB linear-memory maximum; it must not be applied to capacity bytes.
- Planned restart uses the same dispose → reboot → re-open-documents implementation as D1. It waits until no feature request is in flight and every document sync queue is drained, using a short defer/recheck loop if necessary.
- Planned restarts do not read or update D1's five-minute failure cooldown. They have an independent minimum interval of **10 minutes**; repeated over-threshold samples inside it do not restart again.
- Log `[LeetSense] cpp engine memory <N> MB — scheduled restart`, retain the existing ready line, and retain the latest heap sample for D2 evidence. Pyright is unchanged.

Implementation evidence changes the sampling prerequisite: the pinned artifact's `HEAPU8.length` is 2 GiB immediately at boot and can grow to 4 GiB, so wiring it to a 1.25 GiB threshold would schedule every boot and then every rate-limit window. Its 87 wasm exports expose `malloc` and `stackAlloc` but no `sbrk`, `mallinfo`, heap-used, or equivalent query. The shared policy and synthetic seam ship; the production sampler/threshold must remain disabled until the artifact exports a real allocator-usage metric. Rebuilding clangd with such an export is a separate artifact/toolchain decision, not permission to substitute `measureUserAgentSpecificMemory` or add `chrome.processes`.

#### D8 — LSP lifecycle status indicator (F9)

- `LanguageEngineBackend` is the source of truth. It emits `starting` at boot begin and keeps it visible until the engine has booted **and the first current-version diagnostics frame for every live attached document has been sent**. Stale diagnostics do not unlock readiness. The diagnostics frame must precede that document's `ready` frame so `Ready` never claims analysis is complete before Monaco can render the initial markers. It emits `restarting` for watchdog/crash or planned-memory recovery (with a concise cause), `unavailable` on fatal recovery/boot failure (with a human-readable reason), and `off` on idle teardown.
- A late-attaching session receives `starting` until its own first diagnostics frame even when the shared backend is already warm, then receives `ready`. Once ready, routine edits do not toggle the lifecycle text; `Ready` remains stable while subsequent diagnostics update normally.
- Readiness is guarded at both asynchronous boundaries: the backend compares diagnostics with the latest accepted sync target (including a sync still in flight), and the MAIN hook holds an incoming `ready` until it has accepted diagnostics at least as new as the page's current model version (including an edit still in the sync debounce). This prevents a frame the page discards as stale from exposing `Ready`. Activation identity is the `(Monaco model, backend language)` pair, so both model swaps and same-model Python↔C++ switches synchronously reset to `Starting…` and send a fresh sync.
- The only page-facing protocol addition is a validated push modeled on diagnostics: `{ type: 'STATUS', language, state, detail? }`, where state is `starting | ready | restarting | unavailable | off`. It travels offscreen Port → isolated bridge → `window.postMessage` → MAIN hook. The hook may render optimistic `Starting…` when it posts the first `DOC_SYNC`; backend events override it.
- Render plain-DOM status text inside LeetCode's existing left status cluster, immediately to the right of `Saved`. Inherit that cluster's spacing, typography, and theme colors; do not add a badge background, border, shadow, or custom font. Keep the line/column indicator in its existing right-side cluster, set `role="status"` and `aria-live="polite"`, and expose unavailable `detail` through `title`.
- Every engine-backed lifecycle state remains visible until the next backend transition. In particular, `Ready` stays beside `Saved` instead of fading; it is removed only when the backend emits `off`, the language becomes unsupported/JS/TS, the active editor/model changes, navigation tears the editor down, or extension cleanup runs.
- JS/TS show no indicator. Their service is Monaco-native and has no LeetSense backend state; displaying synthetic `Ready` would violate the source-of-truth rule.
- Reuse existing activation/cleanup paths: editor discovery/re-arm and model swaps move/recreate the indicator; unsupported/JS/TS language switches and idle `off` remove it; navigation, CodeMirror fallback, and extension cleanup remove it. A scoped, event-driven observer on the active editor shell may reattach a persistent state when LeetCode replaces only its save-status subtree; it must disconnect on `off`/cleanup and must not become a broad discovery loop.

#### D9 — Structured performance and lifecycle logs (F10)

- Use a consistent `[LeetSense][perf] <event>` prefix with a structured metadata object so a normal console capture can reconstruct engine boot/status/restart/teardown, feature and sync duration/outcome, heap sampling/threshold decisions, engine-port/reconnect activity, and offscreen candidate/probe/close/recreate.
- Lifecycle, recovery, and failures use info/warn/error as appropriate. Per-feature and per-sync timing is hot-path telemetry and uses `console.debug`; timing adds only cheap `performance.now()` reads and must not serialize full responses.
- Never log user source, document text, hover/completion/signature contents, diagnostic messages, URLs beyond extension-owned lifecycle context, or stable user/tab identifiers. Allowed fields include language, method, version number, duration, outcome/error class, result/marker counts, heap MB, session count, and lifecycle reason.
- Keep logs local-only: no storage, network, analytics SDK, new permission, or manifest change.

#### D10 — Tag-driven GitHub Release package (F11)

- Trigger only when a pushed tag matches the `v*.*.*` release namespace. A repository script validates strict `vX.Y.Z` syntax and exact equality with the canonical `package.json`/lockfile version before dependencies are installed or release state changes.
- Use exact commit pins for every workflow action and runtime versions matching the verified local toolchain (Node 24 and Deno 2.7.14), install with `npm ci`, then run `npm run check` and `npm run zip`. The existing release audit remains authoritative for manifest version, permissions, bundled licenses, and archive contents.
- Publish `.output/leetsense-X.Y.Z-chrome.zip` and a matching `.sha256` file through GitHub Releases. Use the pushed tag only (`--verify-tag`); never create a tag implicitly, overwrite an existing release asset, publish to a package registry, or upload to the Chrome Web Store.

#### D11 — Curated GitHub Release notes (F12)

- Extract the exact `## X.Y.Z` section from `CHANGELOG.md` into a release-notes
  artifact. A missing, duplicate, or empty section fails before publication.
- `gh release create` uses the extracted file through `--notes-file`; generated
  notes are not a substitute for the maintained changelog.
- Correct the live v1.2.0 GitHub Release body without moving or recreating its
  tag or replacing its package assets.
- Grant only job-scoped `contents: write`; use the workflow-provided `GITHUB_TOKEN`, no long-lived secret. Keep concurrent runs for the same tag serialized and do not cancel an in-progress release.
- GitHub release publication is coupled to the deliberate approved tag push. Chrome Web Store submission, staged rollout, and the external production-Chrome/Windows/low-RAM gates remain separate manual actions.
- Unit coverage proves the exact tag/version guard. Static verification parses the workflow and checks its trigger, permission, gates, deterministic archive path, checksum, and fail-closed release command. The first pushed release tag is the live end-to-end gate.

## 5. Measurement plan (before → after, recorded in D5)

Baseline column = the 2026-07-18 session above. Same machine/profile discipline as phase 3.1.

| Metric | How | Target |
|---|---|---|
| N1: steady-state completion latency | 3× `std::` and 3× `v.` keystroke-to-popup, warm engine, packaged build | Median materially below baseline (~1.0 s); if the floor resists, record the floor and where the time went |
| N2: completion response size | Log/measure the serialized completion payload for one `std::` request before/after D3 | Material reduction; number recorded |
| N3: post-idle recovery | Repro from D2: idle ≥ 6 min, type, measure time until completions return | Features self-recover without tab reload; worst case ≤ 2 × 15 s timeout + reboot time; log line names the layer |
| N4: diagnostics latency | 3× intentional-error to squiggle | No regression beyond noise vs 920–1175 ms baseline |
| N5: boot | `cpp ready in N ms` cold + warm | No regression beyond noise (flags must not slow boot) |
| N6: feature regression | Python four features, C++ four features (incl. Sema gate), JS/TS diagnostics, language switching, crash/reboot, extension reload | All green on packaged build |
| N7: offscreen idle close/recreate | Close the last LeetCode tab after C++ boot; observe Task Manager; reopen a problem | No offscreen process within ~6 min; a fresh boot restores all four features |
| N8: long-session memory ceiling | ~15+ min continuous C++ editing until threshold (or a temporarily lowered test threshold restored before commit) | Planned restart appears in logs, memory drops, and features continue immediately |
| N9: lifecycle status UI | Fresh page/engine boot, Python↔C++ switch, restart, fatal engine, navigation/reload; both themes | Starting remains until initial diagnostics are delivered, then persistent Ready is visible beside `Saved`; restart/failure is explicit, no stale indicator, accessible/theme-native placement |
| N10: observability capture | Exercise boot, sync, all features, restart, port reconnect, idle close/recreate | One console capture reconstructs timings/outcomes and lifecycle decisions; no user content appears |
| N11: GitHub Release notes | Inspect the published v1.2.0 body and static-test the workflow | Body contains the curated 1.2.0 changelog; future tags fail if their changelog section is missing |

## 6. Acceptance criteria

1. All existing vitest suites pass; new watchdog tests pass; `npm run test:clangd` passes with the D3 flags; `npm run compile` and `npm run build` clean.
2. N3 recovery demonstrated live: a post-idle dead engine self-recovers, with the D1 log line and the D2 layer identification recorded.
3. N1/N2 recorded with before/after values; if latency targets are missed, the report says where the remaining time is spent (this is an honest-floor spec, not a promise spec).
4. N4–N6 show no regressions.
5. Protocol changes are additive only: the validated `STATUS` push, one background↔offscreen lifecycle exchange, and internal heap frames. No manifest change or new permissions. Completion-item documentation loss for C++ is documented in the verification report as a deliberate trade.
6. Reboot-policy change (once-ever → 5-minute cooldown) reflected in the phase 2 crash-policy description wherever docs state it.
7. N7 proves the container process closes after true idle and recreates without a persistent bridge wedge.
8. N8 proves planned memory restart waits for quiescence, preserves documents/features, and leaves the failure cooldown untouched.
9. N9 passes issue #3: startup is never silent, restart/failure states are accurate and useful, both themes are unobtrusive/accessible, and every navigation/model/reload cleanup path leaves no stale indicator.
10. N10 shows complete privacy-safe structured evidence with no material request-latency regression from logging.
11. An exact approved release tag produces a GitHub Release containing the audited deterministic Chrome ZIP and SHA-256 file; mismatched or malformed tags fail before publishing, and no CWS or package-registry action is added.
12. GitHub Releases use the exact curated changelog section as their body; the
    v1.2.0 release is corrected in place without changing its tag or assets.
