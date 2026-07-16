# Phase 1.1 Implementation Tickets

**Spec:** `docs/specs/phase-1.1-spec.md`
**Status:** IMPLEMENTED — automated gates pass; final production-Chrome gate blocked

Strictly sequential — P1.1-1's findings decide P1.1-2's implementation path.

## P1.1-1 — Investigate LeetCode's TS diagnostics suppression

**Status:** COMPLETE — findings recorded in the verification report

- On live LeetCode (JS and TS problems), from the page console / a throwaway hook build, record:
  - Is `monaco.languages.typescript` (with `typescriptDefaults`/`javascriptDefaults`) present in the lc-monaco build?
  - Current `getDiagnosticsOptions()` for both defaults — which flags suppress the squiggles?
  - Does LeetCode re-apply diagnostics options after initial setup (language switch, settings change, SPA navigation)? Determines one-shot vs persistent wrap.
  - Confirm model language ids for JS/TS problems (expected `javascript` / `typescript`).
  - Confirm `getTypeScriptWorker()` availability (fallback path B viability).
- Write findings into the verification report skeleton; pick path A or B.

**Gate:** documented answers to all five questions with console evidence; implementation path chosen.

## P1.1-2 — Enable diagnostics + ambient types

**Status:** IMPLEMENTED — live acceptance checks pending

- Path A: set `noSemanticValidation: false`, `noSyntaxValidation: false`, `noSuggestionDiagnostics: true` on both defaults, with the persistence level P1.1-1's evidence requires (one-shot re-set, or a `setDiagnosticsOptions` wrap mirroring the `updateOptions` pattern — forced flags only, everything else passed through).
- (Path B only if A unavailable: debounced worker-driven `getSemanticDiagnostics`/`getSyntacticDiagnostics` → `setModelMarkers(model, 'leetsense-ts', …)`.)
- `addExtraLib` ambient declarations (`ListNode`, `TreeNode`, `Node`) on both defaults; verify user-shadowing behavior (paste-own-ListNode case) and adjust declaration style if duplicate-identifier errors fire.
- JS quality gate: assess JS diagnostics signal/noise on starter templates before deciding to keep JS enabled, go `checkJs`, or ship TS-only.
- Wire everything into hook activation and extend `__leetsense_cleanup` (restore original diagnostics options, dispose extra libs, unwrap).

**Gate:** screenshot case (`const t = 0; t = "3";` → TS2588 squiggle) works live; linked-list TS problem shows no false missing-name errors; cleanup restores stock behavior.

## P1.1-3 — Verification + docs closeout

**Status:** IN PROGRESS — automated verification and docs complete; live checklist pending

- Run all 8 verification steps from spec §6; record results + the JS quality-gate decision in `docs/specs/phase-1.1-verification.md`.
- Confirm zero diff outside the MAIN-world hook bundle.
- Update `docs/05-roadmap-and-risks.md` (1.1 row), AGENTS.md status + docs index, `docs/01-overview.md` JS/TS line (from "nothing to do" to "diagnostics enabled by us; completions/hover native").

**Gate:** every acceptance criterion in spec §7 checked; docs match shipped reality.
