# Phase 3.3 Implementation Tickets — User-Controlled LSP Lifecycle

**Spec:** `docs/specs/phase-3.3-spec.md`
**Status:** IMPLEMENTED; AUTOMATED/PACKAGE GATES PASS; PACKAGED LEETCODE EDITOR
QA BLOCKED — see `docs/specs/phase-3.3-verification.md`

Order: P3.3-1 → P3.3-2 → P3.3-3 → P3.3-4 → P3.3-5 → P3.3-6.
P3.3-2's backend tests may be developed alongside P3.3-1 after protocol names
are fixed, but integration proceeds in order. Use focused TDD: add only tests
that prove the specified lifecycle/race behavior.

## P3.3-1 — Add validated lifecycle-control protocol (spec D1)

**Status:** DONE — focused protocol and compile gates pass.

- Add `stopped` to the engine lifecycle state union and validator.
- Define validated, correlated bridge and engine-port control frames for
  canonical `python3`/`cpp` languages and `stop`/`start`/`restart` actions.
- Define a distinct control acknowledgement; do not encode it as a completion,
  hover, or signature result.
- Extend frame guards without weakening existing length, language, request-ID,
  or unknown-frame rejection rules.
- Add focused validator tests for valid commands/acks and malformed language,
  action, ID, status, and payload shapes.

**Gate:** focused protocol tests and `npm run compile` pass; no manifest change.

## P3.3-2 — Implement race-safe backend controls (spec D2)

**Status:** DONE — focused backend lifecycle and race gates pass.

- Add a per-backend serialized manual-control path.
- Implement idempotent Stop:
  - set intentional-stop guard first;
  - invalidate boot generation;
  - cancel lifecycle/planned-restart timers and reset failure counters;
  - dispose live/booting client;
  - clear diagnostics while retaining session URI/text/version;
  - publish `stopped` and report inactive lifecycle state.
- While stopped, cache latest `DOC_SYNC`, immediately reject feature requests,
  and never call `getClient()`/watchdog recovery.
- Implement idempotent Start: clear stop guard, boot once, reopen every latest
  session snapshot, and reuse diagnostics-before-ready gating.
- Implement manual Restart from active/unavailable: invalidate and dispose old
  generation, clear diagnostics/fatal/cooldown, boot once, and reopen documents
  without consuming the automatic-restart cooldown.
- Reject restart-while-stopped; collapse duplicate start/restart while already
  transitioning; make Stop win against a deferred boot or recovery.
- Add fake-client/backend tests for every D2 transition, retained latest sync,
  diagnostic clearing/order, duplicate commands, deferred-boot races, cooldown
  independence, and immediate stopped feature errors.

**Gate:** focused backend tests prove all stop/start/restart and race contracts;
existing backend/watchdog/planned-restart tests remain green.

## P3.3-3 — Route controls through the shared offscreen host (spec D3)

**Status:** DONE — router, broadcast, and idle-lifecycle gates pass.

- Extend `EngineRouter` to route each validated command to exactly one backend
  and acknowledge on the requesting port.
- Keep status authorship in the backend and broadcast transitions to every
  attached session for the controlled language.
- Ensure the other language backend is untouched.
- Make stopped backends inactive for offscreen idleness while retaining stopped
  state as long as the host lives; preserve the existing five-minute close/reset
  behavior after the last port disconnects.
- Add engine-host/router and idle-coordinator coverage for global same-language
  effects, cross-language isolation, live-port stopped state, and idle reset.

**Gate:** router/host tests pass; stop/start/restart create no second client and
do not alter offscreen close timing.

## P3.3-4 — Carry correlated controls across the isolated bridge (spec D1, D3)

**Status:** DONE — correlation, validation, and no-replay gates pass.

- Accept only validated MAIN-world control requests.
- Reuse the demand connection/`ENSURE_OFFSCREEN` path, forward commands on the
  engine port, and return the matching acknowledgement/error to MAIN.
- Include controls in the outstanding-request ceiling with separate metadata
  and structured duration/outcome logs.
- On disconnect, fail an unacknowledged control and remove it; never include a
  control command in `replayEngineSession`.
- Preserve existing document and feature forwarding/replay semantics.
- Add bridge tests for success/error correlation, duplicate IDs, outstanding
  ceiling, connection failure, disconnect cleanup, and explicit no-replay.

**Gate:** focused bridge/session-replay tests pass; existing reconnection and
feature traffic tests remain green.

## P3.3-5 — Build the accessible status action menu (spec D4)

**Status:** DONE — focused interaction, accessibility, and cleanup gates pass.

- Refactor `LspStatusIndicator` into an interactive control without changing its
  Saved-row locator or persistent lifecycle rendering.
- Use a native button, nested polite status announcement, `aria-haspopup`, and
  `aria-expanded`; retain inherited LeetCode typography and avoid permanent pill
  chrome.
- Render exact state-to-action mapping:
  - Ready/Unavailable: Restart + Stop;
  - Starting/Restarting: Stop;
  - Stopped: Start;
  - Off: no control.
- Implement menu placement above the bottom row, viewport clamping, global-scope
  description, pointer outside-close, and the specified Enter/Space/Arrow/Home/
  End/Escape/Tab focus behavior.
- Post one correlated control action to the bridge, close the menu, suppress
  repeat submission until completion, and expose bounded failures without
  inventing lifecycle status.
- Ensure status-subtree replacement, editor/language changes, CodeMirror swaps,
  and hook cleanup cannot duplicate UI or leak menus/listeners.
- Extend fake-DOM/status tests (or extract a focused controller seam) for labels,
  action mapping, keyboard/pointer operation, pending/error state, reattachment,
  and cleanup. Add hook-level coverage for control message creation/response.

**Gate:** status and hook tests pass; the existing status indicator remains
visually native and accessible for non-interactive lifecycle updates.

## P3.3-6 — Full verification and documentation closeout (spec D5, §7–§8)

**Status:** PARTIAL — automated/package gates and documentation are complete;
the packaged LeetCode scenarios are blocked as recorded in the verification
report.

- Run `npm test`, `npm run test:clangd`, `npm run compile`, `npm run build`, and
  `npm run audit:release`.
- Run every packaged Chrome/Helium scenario in spec §7 for both Python and C++,
  including two-tab global behavior, cross-language isolation, edit-while-
  stopped, stop-during-boot, reload within grace, idle-host reset, SPA/editor
  replacement, extension reload, mouse, keyboard, and focus behavior.
- Confirm the built manifest still declares exactly `offscreen`, with no
  `storage`, host, optional, or web-accessible-resource expansion.
- Create `docs/specs/phase-3.3-verification.md` with command output, exact build,
  browser version, transition evidence, failures/blockers, and the final gate
  ledger.
- After implementation evidence is complete, update the docs index, overview,
  roadmap/status text, changelog/release notes, and any architecture lifecycle
  wording affected by the new control protocol. Do not mark complete before
  packaged-browser evidence passes.

**Gate:** every Phase 3.3 acceptance criterion is evidenced; documentation
matches shipped behavior; no existing v1.2.0 external gate is misreported.
