# Phase 3.3 Spec — User-Controlled LSP Lifecycle

**Status:** implementation complete 2026-08-12; automated/package gates pass;
packaged LeetCode editor acceptance is blocked by fresh-profile Cloudflare
**Depends on:** Phase 3.2 lifecycle status, recovery, and idle offscreen close/recreate
**Blocks:** nothing; this is an additive editor control
**Reference docs:** `docs/specs/phase-3.2-spec.md`, `docs/specs/phase-3.2-verification.md`, `docs/03-architecture.md`

---

## 1. Objective

Make the Python and C++ language-server lifecycle controllable from the existing
status text beside LeetCode's `Saved` label:

- an active or unavailable LSP can be restarted;
- an active LSP can be intentionally stopped;
- a stopped LSP can be started again; and
- every affected LeetCode tab shows the same backend-authored lifecycle state.

This should behave like an IDE language-server command, not like a permanent
extension setting. The control must use the existing MAIN-world → isolated
bridge → offscreen-engine path, remain race-safe with Phase 3.2 recovery, and
add no permissions or new extension surface.

## 2. Product decisions

| Decision | Contract |
|---|---|
| Scope | Controls are per language and global to the extension's one shared backend for that language. Stopping C++ affects every open C++ LeetCode tab, but not Python. |
| Lifetime | An intentional stop lasts for the current offscreen-host lifetime. It survives ordinary page reload/reconnect while the host remains alive, but resets after Chrome exits or the idle offscreen host closes. |
| Persistence | No `storage` permission and no persistent preference. A durable per-language kill switch is a separate settings feature, not part of this phase. |
| Status model | Add `stopped` as a distinct user-authored lifecycle state. `off` continues to mean no active session/backend; `unavailable` continues to mean failure or recovery cooldown. |
| Restart semantics | Restart is a clean manual dispose → boot → document re-open. It bypasses and resets failure/cooldown state without consuming the automatic-restart cooldown. |
| UI | The existing status text becomes an accessible menu button. It keeps LeetCode's typography and opens a compact editor-style action menu. |

The global scope is required by the current architecture: Python and C++ each
have one `LanguageEngineBackend` and one language client shared across connected
tabs. A tab-local restart would require a client per tab and would materially
increase clangd memory.

## 3. Non-goals

- Persistent enable/disable settings or a toolbar/options-page toggle.
- Per-tab or per-problem language-server processes.
- Controls for JavaScript/TypeScript, which use LeetCode's bundled TypeScript
  service rather than a LeetSense LSP.
- A command palette, keyboard shortcut, browser context menu, or notification.
- Changes to Phase 3.2's automatic watchdog, cooldown duration, memory policy,
  idle grace, or offscreen close rules beyond making them honor a user stop.
- New permissions, host permissions, analytics, or logging of source code.

## 4. Deliverables

| # | Deliverable | Definition |
|---|---|---|
| D1 | Validated lifecycle-control protocol | Additive correlated `stop`, `start`, and `restart` commands travel across both bridge boundaries, receive success/error acknowledgements, and are never replayed after disconnect. |
| D2 | Race-safe backend controls | `LanguageEngineBackend` can stop, start, and manually restart while preserving session documents and preventing an older boot/recovery from resurrecting a stopped engine. |
| D3 | Global per-language routing | The offscreen router sends a command to exactly one language backend; its status push reaches every session attached to that backend. |
| D4 | Accessible status action menu | The existing Python/C++ status is clickable and keyboard-operable, with state-appropriate actions and no stale menu after editor/status replacement. |
| D5 | Lifecycle and UI regression coverage | Focused protocol, backend, bridge, router, status-control, and readiness tests plus packaged-build manual verification. |

## 5. Component requirements

### D1 — Protocol and bridge

- Add `stopped` to `ENGINE_STATUS_STATES` and all runtime validators.
- Add one correlated MAIN-to-extension control request with:
  - canonical language: `python3` or `cpp`;
  - action: `stop`, `start`, or `restart`; and
  - a bounded request ID using the existing request-ID rules.
- Add an engine-port control request and an explicit acknowledgement frame.
  Do not overload a feature result with control state.
- The isolated bridge validates the MAIN-world request, obtains the existing
  engine port, forwards the command, and returns its acknowledgement/error.
- Control requests count toward the existing outstanding-request ceiling but
  are tracked separately from completion/hover/signature requests.
- A control command is **never replayed** by session recovery. If the port
  disconnects before acknowledgement, that command fails and the user may try
  again. Replaying `restart` could otherwise restart twice.
- Existing `DOC_SYNC` replay remains unchanged. When the backend is stopped,
  replay refreshes its cached document snapshot without booting the client.
- Invalid language/action/frame shapes are ignored or rejected at the same
  trust boundaries as existing feature messages.

### D2 — Backend lifecycle semantics

The backend serializes manual lifecycle commands per language. Commands from
different tabs cannot interleave two dispose/boot sequences.

#### Stop

- `stop` is idempotent.
- Set the intentional-stop guard before awaiting cleanup. Increment/invalidate
  the boot generation so a client created by an older boot or recovery is
  immediately disposed and cannot publish `ready`.
- Cancel idle, planned-memory-restart, and pending planned-restart timers; clear
  fatal/cooldown and consecutive-timeout state; dispose the live client.
- Clear LeetSense diagnostics in every attached session, mark each document as
  not open and diagnostics-not-ready, but retain its latest text/version/URI.
- Publish `stopped` to all attached sessions and notify the offscreen idle
  coordinator that no client is active.
- A feature request received while stopped fails immediately with a bounded
  `Language server is stopped` error. It must not boot or enter the watchdog.
- A `DOC_SYNC` received while stopped updates the retained latest document
  text/version and returns/sends `stopped`; it must not boot the client.

#### Start

- `start` is offered only for `stopped`, but is idempotent at the backend so
  duplicate clicks/tabs cannot create duplicate clients.
- Clear the intentional-stop guard, publish `starting`, boot one client, and
  open the latest retained document for every connected session.
- Readiness follows Phase 3.2 unchanged: each session remains `starting` until
  its current-version diagnostics arrive; `ready` is published only after all
  attached sessions satisfy that gate.
- A failed start publishes `unavailable` with the bounded backend-authored
  detail and returns an error acknowledgement.

#### Restart

- `restart` is available from `ready` and `unavailable`. It is not offered while
  stopped; a directly received restart-while-stopped command is rejected with
  `Start the language server instead`.
- Publish `restarting`, invalidate/dispose any live or booting generation, clear
  diagnostics, reset fatal and automatic-recovery cooldown state, then boot one
  fresh client and reopen the latest documents.
- A manual restart neither consumes nor is blocked by Phase 3.2's automatic
  restart cooldown. A later real failure starts a fresh cooldown window.
- While already `starting` or `restarting`, duplicate start/restart commands
  acknowledge as no-ops; they do not queue another restart.
- `stop` received during starting/restarting takes precedence and prevents that
  in-flight generation from becoming ready.

### D3 — Router and offscreen lifetime

- `EngineRouter` routes a validated control request to `python` or `cpp` and
  sends the acknowledgement on the requesting port.
- The backend remains the sole lifecycle-status authority. MAIN must not invent
  optimistic `starting`, `stopped`, or `ready` states for control actions.
- A status transition is broadcast to every session currently attached to the
  controlled backend, so all open same-language tabs converge.
- Stopping one backend does not release or alter sessions on the other backend.
- A stopped backend reports inactive to `OffscreenIdleCoordinator`. With live
  ports, the host stays present. After the last port disconnects, the existing
  five-minute zero-port/unbooted grace may close it; reopening later returns to
  normal automatic startup. This reset is intentional and requires no storage.
- Bridge/offscreen reconnection while the host is still alive preserves the
  backend's stopped state and replays only the current document snapshot.

### D4 — Status menu UX and accessibility

- Keep the visible labels:
  - `Python LSP: Ready`, `Starting…`, `Restarting…`, `Unavailable`, `Stopped`;
  - equivalent `C++ LSP: …` labels.
- Render the visible status as a real button styled with inherited LeetCode
  typography: transparent background, no permanent pill/border, pointer cursor,
  and a subtle hover/focus treatment. Do not make a `role="status"` span itself
  clickable; keep lifecycle announcements in a nested polite live region.
- The button exposes `aria-haspopup="menu"` and accurate `aria-expanded`.
- State-to-action mapping:

  | State | Menu actions |
  |---|---|
  | `ready` | `Restart <language> LSP`, `Stop <language> LSP` |
  | `unavailable` | `Restart <language> LSP`, `Stop <language> LSP` |
  | `starting` / `restarting` | `Stop <language> LSP` |
  | `stopped` | `Start <language> LSP` |
  | `off` | no rendered control |

- The menu identifies that the action applies to all open LeetCode tabs, using
  concise supporting text or an accessible description without cluttering the
  status row.
- Keyboard behavior: Enter/Space opens; Arrow Up/Down moves between actions;
  Home/End select first/last; Escape closes and restores button focus; Tab
  closes without trapping focus. Pointer-down outside and editor deactivation
  close the menu.
- The menu opens above the bottom status row when space permits and remains
  inside the viewport. Use only extension-created DOM/CSS; no remote assets.
- Selecting an action closes the menu and prevents repeated submission until
  acknowledgement/error. Status changes arrive independently from the backend.
  On command failure, re-enable the control and expose the bounded error through
  the menu/button accessible description; do not claim a lifecycle transition.
- LeetCode replacing the status subtree must reattach one button, not duplicate
  the button or leave an orphaned menu/listener. Hook cleanup removes the button,
  menu, global listeners, and pending UI state.

## 6. Observability and privacy

- Add structured events for `engine.control.requested` and
  `engine.control.completed` with language, action, duration, and outcome.
- Backend status and teardown events continue through existing Phase 3.2 logs.
- Do not log document text, positions, completion contents, or diagnostic text.
- A normal intentional stop must not be logged as a crash, fatal recovery, or
  request timeout.

## 7. Verification plan

### Automated

1. Protocol validators accept only canonical languages/actions, bounded IDs,
   valid acknowledgements, and the new `stopped` status.
2. Backend tests prove:
   - ready → stop disposes once, clears diagnostics, preserves sessions/docs,
     rejects features without reboot, and accepts sync without reboot;
   - stopped → start boots once, reopens the latest documents, and respects the
     diagnostics-before-ready gate;
   - unavailable → restart clears failure/cooldown and recovers;
   - restart does not consume automatic-recovery cooldown;
   - stop during boot/restart wins and the stale generation is disposed;
   - duplicate/concurrent controls do not create duplicate clients; and
   - Python and C++ control state is independent.
3. Bridge/router tests prove global status broadcast, correlated acknowledgement,
   outstanding-limit behavior, disconnect failure, and no control replay.
4. Status-control tests prove labels/action mapping, pointer and keyboard menu
   behavior, pending/error behavior, reattachment, outside-close, and cleanup.
5. Existing engine-host, engine-ready-gate, bridge, hook lifecycle, protocol,
   offscreen-idle, and status-indicator tests remain green.

### Packaged Chrome/Helium

For both Python and C++ on `.output/chrome-mv3`:

1. From `Ready`, choose Restart; observe `Restarting…` → `Ready`, diagnostics
   clear/reappear, and completion/hover/signature help recover.
2. From `Ready`, choose Stop; observe `Stopped`, cleared diagnostics, empty
   LeetSense feature responses, no worker, and no automatic reboot after edits.
3. Edit while stopped, then Start; confirm the newest editor contents are opened
   and diagnostics-before-ready ordering is preserved.
4. With two same-language tabs open, control from one and confirm both statuses
   change; confirm the other language remains unaffected.
5. Stop during a cold clangd boot and during restart; confirm no late `Ready` and
   no surviving worker from the invalidated generation.
6. Reload a stopped tab within the offscreen grace; confirm it remains stopped.
   Close all tabs, wait for idle offscreen close, reopen, and confirm automatic
   startup resets as specified.
7. Verify mouse and full keyboard operation, focus return, viewport positioning,
   LeetCode SPA navigation/editor replacement, extension reload, and cleanup.
8. Confirm normal actions produce no uncaught page, bridge, service-worker,
   offscreen, or worker errors.

## 8. Acceptance criteria

1. The action menu and backend behavior match every state/action contract above
   for Python and C++.
2. Stop cannot be undone by document sync, watchdog recovery, a planned restart,
   a stale boot promise, or bridge replay; only Start or host-lifetime reset can
   resume automatic operation.
3. Manual Restart reliably recovers both healthy and unavailable engines without
   entering or consuming the automatic-restart cooldown.
4. Same-language tabs converge on backend-authored state; the other language and
   JS/TS behavior remain unchanged.
5. No manifest permission or host-permission change; release audit continues to
   require exactly `offscreen`.
6. Focused tests, full `npm test`, `npm run test:clangd`, `npm run compile`,
   `npm run build`, and `npm run audit:release` pass.
7. Packaged-browser evidence is recorded in a new Phase 3.3 verification report
   before the feature is called complete.

Implementation evidence and the remaining live acceptance blocker are recorded
in `docs/specs/phase-3.3-verification.md`.

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Stop races an in-flight boot/recovery and the old client later publishes ready | Set the stop guard first and invalidate the generation before awaiting disposal; test deferred boot promises. |
| Restart is replayed after a port drop and executes twice | Control commands are correlated but explicitly excluded from session replay. |
| One tab surprises another by stopping the shared backend | Use global wording/accessibility description and broadcast the status immediately to all attached same-language sessions. |
| Stopped documents become stale | Continue accepting/caching the latest full sync while stopped; open the newest version on Start. |
| Interactive status UI harms accessibility or leaks listeners across SPA updates | Use native button/menu semantics, specified focus behavior, and ownership-based cleanup/reattachment tests. |
| Persistence grows into a store/settings change | Keep state in the offscreen backend only; adding `storage` requires a separately approved settings spec. |
