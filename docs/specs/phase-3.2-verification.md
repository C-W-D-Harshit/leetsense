# Phase 3.2 Verification — Engine Resilience & Lifecycle UX

**Date:** 2026-07-18; release-automation update 2026-07-24

**Status:** automated gates and exact unpacked-build Helium/Chromium QA pass; production-Chrome QA, the clangd used-heap signal, and the first tag-driven GitHub Release run remain blocked

**Build:** `.output/chrome-mv3` from `npm run build`, manifest v1.2.0

**Archive:** `.output/leetsense-1.2.0-chrome.zip`

## Automated gates

| Gate | Result |
|---|---|
| `npm run version:check` | PASS — package and root lockfile entries are v1.2.0 |
| `npm test` | PASS — 13 files, 70 tests, including release-tag and parsed-workflow coverage |
| `npm run test:clangd` | PASS — semantic `std::vector` members, hover, signature help, and diagnostics |
| `npm run compile` | PASS |
| `npm run build` | PASS — WXT Chrome MV3 production build, 109.06 MB unpacked |
| `npm run audit:release` | PASS — generated manifest v1.2.0; 109,055,718 emitted bytes, 89 production licenses, only the existing `offscreen` permission |
| `npm run zip` | PASS — 115 files, 23,756,738 bytes, deterministic 1980 timestamp normalization, SHA-256 sidecar emitted |
| GitHub release guard | PASS local — exact `v1.2.0` accepted; malformed and mismatched tags rejected before publishing |
| GitHub release workflow | PASS static — parsed YAML has tag-only trigger, minimal permission, pinned runtimes, full gates, deterministic ZIP/checksum assets, and `--verify-tag`; first pushed tag remains the live gate |
| Manifest/permissions | UNCHANGED — no new permission, CSP, or network path |

The v1.2.0 archive SHA-256 is
`477de21147113ebe2efae118f2ea0b5824e7a09a13e3b541a86a35a488695c6e`.
The matching local sidecar is
`.output/leetsense-1.2.0-chrome.zip.sha256`.
It is the Chrome Web Store upload candidate pending the external QA and public
policy URL gates listed below; no release tag or store upload has been made.

New test coverage proves:

- two typed feature timeouts reboot once and re-open documents; success resets the count; the five-minute failure cooldown prevents loops and later permits recovery;
- planned restart is shared with recovery, waits for feature/sync quiescence, re-opens documents, has an independent ten-minute limit, and does not consume failure cooldown;
- lifecycle states cover starting, current-diagnostics-before-ready (including pending-sync and page-debounce stale-version rejection), restart, fatal/unavailable, idle off, per-session late-attach gating, same-model language switches, and warm model swaps;
- `STATUS` and offscreen-control validators reject malformed frames;
- true-idle notification requires zero Ports and zero live/booting clients; background fresh-probe vetoes stale close and close→ensure recreates the document;
- reconnect replays the latest document sync before outstanding feature frames, and exhausting the single automatic retry does not block a later user-demand connection;
- the accessible status indicator anchors immediately after the real save-state node, ignores competing caption clusters, reattaches persistent states after a scoped status-subtree replacement, moves between editor roots, cleans up, exposes fatal detail, and keeps Ready visible until a lifecycle/cleanup transition;
- structured logs retain only approved scalar metadata and drop user text/response objects.
- the release guard accepts only the exact v-prefixed canonical version, and the parsed GitHub workflow preserves tag-only publication, complete gates, minimal permission, deterministic package/checksum assets, and fail-closed tag handling.

## Completion workload and prelude measurements

The browserless harness can reproduce the baseline and Phase 3.2 profiles against the same pinned artifact.

| Probe | Baseline | Phase 3.2 full prelude | Phase 3.2 trimmed experiment |
|---|---:|---:|---:|
| `std::` latency, 3 runs (ms) | 1224 / 156 / 94 | 1149 / 88 / 102 | 1233 / 108 / 93 |
| `std::` median | 156 ms | 102 ms | 108 ms |
| `std::` representative response | 51,885 B | 49,388 B | 47,045 B |
| `values.` latency, 3 runs (ms) | 515 / 101 / 111 | 323 / 83 / 101 | 1699 / 76 / 84 |
| `values.` median | 111 ms | 101 ms | 84 ms |
| `values.` representative response | 15,070 B / 43 items | 9,924 B / 32 items | measured as an experiment only |

The trimmed experiment removed `tuple`, `bitset`, `array`, `limits`, and `memory`. It improved the warm vector median by 17 ms but made the `std::` median 6 ms slower and introduced a 1699 ms cold outlier. This misses the spec's 100 ms threshold, so the full 21-header prelude stays. The completion flags and dropped per-item documentation remain; C++ hover documentation is unchanged.

The final scripted acceptance run returned 32 completion items and all 18 expected semantic vector members. Its combined cold boot/warmup/probe was 22,795 ms in this run; live packaged boot remains required because the browserless harness includes resource setup and fixed waits.

## clangd memory-ceiling finding

The planned-restart backend is implemented and synthetic tests are green, but the production threshold is deliberately not enabled because the requested sampling handle is not a used-memory metric:

- `public/clangd/clangd.js` defaults `INITIAL_MEMORY` to 2,147,483,648 bytes and declares a 4,294,967,296-byte maximum;
- `Module.HEAPU8.length` / `wasmMemory.buffer.byteLength` therefore reports 2 GiB immediately at boot, already above the proposed 1.25 GiB threshold;
- `WebAssembly.Module.exports()` reports 87 exports; memory/allocator-related names are only `malloc` and `stackAlloc`, with no `sbrk`, `mallinfo`, heap-used, or equivalent query.

Using `HEAPU8.length` would schedule a restart on every boot and again after each rate-limit window, regardless of real resident use. The safe closeout is to keep the tested policy dormant until a rebuilt or upstream artifact exposes allocator-used/committed bytes. No prohibited browser memory API, `chrome.processes` permission, or manifest change was substituted.

## N1–N10 ledger

| Metric | Result |
|---|---|
| N1 completion latency | PASS browserless — median `std::` 156→102 ms; vector 111→101 ms. Packaged keystroke-to-popup still pending. |
| N2 completion response size | PARTIAL WIN — representative `std::` 51,885→49,388 B; vector 15,070→9,924 B and 43→32 items. |
| N3 post-idle recovery/root cause | PARTIAL — the exact unpacked build survived offscreen close/recreation; watchdog hang injection remains synthetic. A truthful clangd used-heap sample is unavailable for the artifact reason above. |
| N4 diagnostics latency | PASS correctness live/browserless — live C++ diagnostics rendered and telemetry reported marker counts; timing remains event-driven rather than a keystroke video measurement. |
| N5 boot | PASS live Helium — C++ ready in 3,460 ms and Python ready in 1,214 ms in the captured first session. |
| N6 feature regression | PASS — live completion worked for C++/Python, native typed array completion worked for JS/TS, and live C++ hover/signature/diagnostics worked after fresh recreation. |
| N7 offscreen close/recreate | PASS live Helium — Task Manager removed LeetSense and its two Pyright workers 5 min 2 s after the last tab closed; reopening produced Starting → Ready and working C++ features. |
| N8 memory ceiling | POLICY PASS synthetic; production sampler and live memory-drop check blocked by the artifact limitation above. |
| N9 lifecycle status UI | PASS live placement/persistence/order — final packaged C++ stayed on Starting while a stale version-1 diagnostic arrived, rendered five current-version markers, then showed Ready beside `Saved`; exact-package C++→Python3→C++ switching showed Starting→Ready for each new activation. Ready remains persistent and JS/TS suppression passes. Restart/fatal injection and the light-theme screenshot remain pending. |
| N10 observability | PASS live — page and offscreen consoles exposed structured boot, status, sync, diagnostics, feature latency/result count, Port-session, reconnect, and UI events without source text. |

## Live unpacked-build evidence and remaining handoff

Helium/Chromium loaded the exact `.output/chrome-mv3` directory. The live pass on 2026-07-18 established:

1. C++ and Python each showed `Starting…` then persistent `Ready` immediately to the right of `Saved`; captured cold boot times were 3,460 ms and 1,214 ms. The final C++ build remained visible after an explicit eight-second post-ready wait.
2. The final reviewed diagnostics-ordering recheck captured a 3,839 ms C++ boot. The console then showed sync through version 2, version-1 diagnostics explicitly logged as `outcome: stale`, version-2 diagnostics with five markers logged as `outcome: current`, and only then `engine.status` `ready`. The corresponding screenshot shows the five editor markers already rendered with persistent `Ready` beside `Saved`. After the activation-identity review fix, the exact final package also showed C++→Python3→C++ each reset synchronously to `Starting…` and advance to `Ready` after analysis.
3. C++ completion completed in 117 ms offscreen / 118 ms at the bridge / 150 ms at the hook. Python completion completed in 552 / 554 / 588 ms. Both returned normally; the synthetic probe line used during QA had no applicable items.
4. C++ hover displayed the `std::unordered_map` type/source, signature help displayed `size() -> size_type`, and diagnostics were visibly marked and reported by count.
5. JavaScript and TypeScript showed Monaco's native typed `Array<number>` completion list and no LSP indicator, including a direct switch from Python to JavaScript.
6. With the final LeetCode tab closed, Helium Task Manager initially showed LeetSense plus two Pyright workers. The whole task group disappeared after 5 min 2 s. Reopening Two Sum and switching to C++ showed a fresh `Starting…` → `Ready`, after which completion, hover, signature help, and diagnostics still worked.
7. Structured logs in the page and offscreen contexts made boot, sync, diagnostics, feature work, connection count, and lifecycle timings directly readable. No editor source or response payload was logged.

Remaining production-Chrome/user-assisted checks:

1. Force a worker failure: `Restarting…` appears; a second failure inside cooldown shows `Unavailable` with concise title detail.
2. Leave an active C++ tab idle for at least six minutes, type, and record watchdog/Port/process evidence.
3. Capture the native-style status indicator in LeetCode light theme (the earlier floating treatment was inspected only in dark theme and has now been replaced).
4. After a clangd artifact with used-memory reporting is available, exercise the 1.25 GiB planned restart and record before/after Task Manager memory.

## GitHub issue #3

Implementation and automated evidence correspond to [issue #3 — Show LSP loading and readiness status in the editor](https://github.com/C-W-D-Harshit/leetsense/issues/3). The issue intentionally remains open for the user's packaged-build live QA and screenshot approval; this report is the implementation evidence link, not an instruction to auto-close it.

The implementation/live-QA summary was posted in [issue comment #5011072351](https://github.com/C-W-D-Harshit/leetsense/issues/3#issuecomment-5011072351) without closing the issue.
