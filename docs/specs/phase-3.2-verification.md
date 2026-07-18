# Phase 3.2 Verification — Engine Resilience & Lifecycle UX

**Date:** 2026-07-18

**Status:** automated implementation gates pass; production-Chrome QA and the clangd used-heap signal remain blocked

**Build:** `.output/chrome-mv3` from `npm run build`

## Automated gates

| Gate | Result |
|---|---|
| `npm test` | PASS — 10 files, 55 tests |
| `npm run test:clangd` | PASS — semantic `std::vector` members, hover, signature help, and diagnostics |
| `npm run compile` | PASS |
| `npm run build` | PASS — WXT Chrome MV3 production build, 109.05 MB unpacked |
| Manifest/permissions | UNCHANGED — no new permission, CSP, or network path |

New test coverage proves:

- two typed feature timeouts reboot once and re-open documents; success resets the count; the five-minute failure cooldown prevents loops and later permits recovery;
- planned restart is shared with recovery, waits for feature/sync quiescence, re-opens documents, has an independent ten-minute limit, and does not consume failure cooldown;
- lifecycle states cover starting, ready, restart, fatal/unavailable, idle off, and late attach;
- `STATUS` and offscreen-control validators reject malformed frames;
- true-idle notification requires zero Ports and zero live/booting clients; background fresh-probe vetoes stale close and close→ensure recreates the document;
- exhausting the single automatic bridge retry does not block a later user-demand connection;
- the accessible status pill moves between editor roots, cleans up, exposes fatal detail, and fades Ready after four seconds;
- structured logs retain only approved scalar metadata and drop user text/response objects.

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
| N3 post-idle recovery/root cause | BLOCKED — exact packaged build could not be loaded by this environment; watchdog is covered synthetically. Record latest truthful heap/process sample during the live repro. |
| N4 diagnostics latency | BLOCKED live; clangd diagnostic correctness passes browserless. |
| N5 boot | BLOCKED live; browserless combined run recorded 22,795 ms and is not a popup-latency proxy. |
| N6 feature regression | PASS automated/browserless; packaged Python/C++/JS/TS and switching matrix pending. |
| N7 offscreen close/recreate | PASS synthetic; Chrome Task Manager disappearance/recreation pending. |
| N8 memory ceiling | POLICY PASS synthetic; production sampler and live memory-drop check blocked by the artifact limitation above. |
| N9 lifecycle status UI | PASS unit/transport; packaged startup/restart/fatal flows and dark/light screenshots pending. |
| N10 observability | PASS automated privacy gate; multi-context packaged console capture pending. |

## Live Chrome blocker and handoff

The available Chrome-control surface rejects `chrome://extensions`, so it cannot load `.output/chrome-mv3` as an unpacked extension. Testing the installed store build would not verify this working tree. A user-assisted pass must load the directory manually, then leave a LeetCode C++ problem tab open for the requested checks.

Required final pass:

1. Fresh C++/Python page and language switch: Starting → Ready; all four features work.
2. Force a worker failure: Restarting appears; a second failure inside cooldown shows Unavailable with concise title detail.
3. Leave an active C++ tab idle for at least six minutes, type, and record watchdog/Port/process evidence plus the latest truthful memory observation.
4. Close the last LeetCode tab: the offscreen Task Manager row disappears within about six minutes; reopen and verify fresh boot plus all four features.
5. Navigate/reload/switch to JS/TS: no stale pill and no synthetic JS/TS status.
6. Capture the status pill in LeetCode dark and light themes for the listing refresh.
7. After a clangd artifact with used-memory reporting is available, exercise the 1.25 GiB planned restart and record before/after Task Manager memory.

## GitHub issue #3

Implementation and automated evidence correspond to [issue #3 — Show LSP loading and readiness status in the editor](https://github.com/C-W-D-Harshit/leetsense/issues/3). The issue intentionally remains open for the user's packaged-build live QA and screenshot approval; this report is the implementation evidence link, not an instruction to auto-close it.
