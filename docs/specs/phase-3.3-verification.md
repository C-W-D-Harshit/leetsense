# Phase 3.3 Verification — User-Controlled LSP Lifecycle

**Date:** 2026-08-12

**Status:** implementation and automated/package gates pass; packaged LeetCode
editor QA is blocked by the fresh-profile Cloudflare challenge

**Build:** `.output/chrome-mv3` from `npm run check`, manifest v1.2.1

## Implementation evidence

The packaged implementation adds a per-language lifecycle command path from the
Monaco page, through the isolated bridge, to the shared offscreen backend:

- Python 3 and C++ expose state-appropriate Start, Stop, and Restart actions on
  the existing status beside LeetCode's `Saved` label.
- Commands use validated, correlated request and acknowledgement frames and are
  never included in bridge replay.
- Stop invalidates older boot generations, disposes the client, clears
  diagnostics, retains the latest document, suppresses feature-triggered boots,
  and broadcasts `stopped` to every same-language session.
- Start and manual Restart serialize backend work, reopen each session's newest
  snapshot, and retain the diagnostics-before-Ready gate.
- The status control uses a native button and menu semantics, keyboard focus
  management, outside-close behavior, pending suppression, bounded accessible
  errors, and ownership-based cleanup during editor replacement.
- Structured control logs contain only language, action, duration, and outcome.

## Automated and package gates

| Gate | Result |
|---|---|
| `npm test` | PASS — 18 files, 95 tests |
| `npm run test:clangd` | PASS — 32 completion items plus semantic vector members, hover, signature help, and diagnostics; 8,684 ms combined boot/warmup/probe in this run |
| `npm run compile` | PASS |
| `npm run build` | PASS — WXT Chrome MV3 production build, 109.07 MB unpacked |
| `npm run audit:release` | PASS — manifest v1.2.1, 109,068,374 emitted bytes, 89 production licenses |
| Manifest/permissions | PASS — exactly `permissions: ["offscreen"]`; no host, optional, or web-accessible-resource expansion |

`npm run check` ran the version check, full Vitest suite, real clangd acceptance
harness, strict TypeScript compilation, production build, and release audit as
one successful gate.

Focused coverage proves:

- runtime validators accept only canonical `python3`/`cpp` languages, supported
  actions, bounded correlated frames, explicit acknowledgements, and the new
  `stopped` state;
- ready → stop, stopped document caching, immediate stopped feature errors,
  stopped → start, unavailable → manual restart, stop-during-boot precedence,
  duplicate-control collapse, cooldown independence, and same-language status
  broadcast;
- exact-language routing, correlated bridge conversion, mismatch rejection,
  and explicit exclusion of controls from reconnect replay; and
- menu action mapping, mouse and keyboard behavior, pending/error handling,
  subtree reattachment, outside-close, and cleanup.

## Packaged-browser attempt

| Environment | Evidence | Result |
|---|---|---|
| Google Chrome 151.0.7922.109, isolated temporary profile | Loaded the exact `.output/chrome-mv3` directory and exposed the LeetSense extension service-worker target | PASS for unpacked loading only |
| LeetCode in that profile | Navigation stopped at Cloudflare's `Just a moment...` challenge before Monaco loaded | BLOCKED |
| Helium 0.15.3.1 / Chromium 151.0.7922.108 | The existing unpacked LeetSense v1.2.1 installation was present and enabled | NOT USED — the authenticated browser was actively in use, so its state was not taken over for QA |

No challenge bypass was attempted. Because Monaco never loaded in the isolated
profile, this run provides no live evidence for the menu or engine transitions.
The following required scenarios therefore remain blocked rather than passed:

1. Python and C++ Ready → Restart → Ready feature recovery.
2. Ready → Stop, diagnostic clearing, and edit-without-reboot behavior.
3. Stopped → Start using the newest retained editor text and diagnostics-first
   readiness.
4. Same-language two-tab convergence and cross-language isolation.
5. Stop during cold clangd boot and during manual restart.
6. Stopped-state retention across reload, followed by reset after true-idle
   offscreen close.
7. Mouse, full keyboard/focus, viewport placement, SPA/editor replacement, and
   extension-reload cleanup.
8. Page, bridge, service-worker, offscreen, and worker console review during the
   above actions.

## Phase 3.3 gate ledger

| Acceptance area | Result |
|---|---|
| Protocol, bridge, router, and backend lifecycle behavior | PASS automated |
| Accessible status-menu behavior and cleanup | PASS automated |
| Existing lifecycle, reconnect, readiness, and idle regressions | PASS automated |
| Full release gate and unchanged manifest surface | PASS |
| Exact unpacked extension loads in Chrome | PASS |
| Packaged LeetCode editor scenarios for Python and C++ | BLOCKED — Cloudflare challenge in isolated profile |
| Final Phase 3.3 acceptance | BLOCKED pending the packaged-editor scenarios above |

The implementation is ready for that browser handoff, but Phase 3.3 must not be
represented as fully accepted until the blocked scenarios have live evidence.
