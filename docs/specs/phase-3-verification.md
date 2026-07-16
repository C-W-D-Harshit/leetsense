# Phase 3 Verification Record

**Date:** 2026-07-16  
**Status:** LOCAL RELEASE CANDIDATE PASS; EXTERNAL RELEASE GATES BLOCKED  
**Build:** `.output/chrome-mv3`  
**Archive:** `.output/leet-sense-1.0.0-chrome.zip`

Phase 3 completed every repository-local deliverable that can be verified
without a production Chrome browser, Windows/8 GB environment, public project
URL, or Chrome Web Store dashboard. The extension is not described as shipped:
live QA, real screenshots, submission/review, and the release tag remain
blocked. No missing measurement is replaced by an estimate.

## Automated and package gates

| Check | Result | Evidence |
|---|---|---|
| Unit tests | PASS | `npm test`: 5 files, 29 tests |
| clangd WebAssembly acceptance | PASS | 43 completion items; 18 semantic vector members; hover, two signature overloads, and intentional diagnostic pass |
| Strict TypeScript | PASS | `npm run compile` |
| Production build | PASS | WXT 0.20.27, Chrome MV3 |
| Release audit | PASS | identity/version/description/homepage, action popup, Chrome floor, icons, legal files, provenance hashes, permissions, and resources |
| Manifest permissions | PASS | exactly `offscreen`; no host or optional permissions |
| Web-accessible resources | PASS | none emitted |
| Content-script scope | PASS | both scripts match only `https://leetcode.com/problems/*` |
| Extension-update invalidation | PASS (static/automated) | isolated bridge uses WXT context validity and `onInvalidated`; outstanding requests fail and ports disconnect |
| npm production audit | RECORDED RISK | five low-severity transitive findings through `browser-basedpyright` → `crypto-browserify` → `elliptic`; no moderate/high/critical findings and no fix available |

The final `npm run check` passed after the popup, legal package, padded store
icon, and deterministic packaging changes were present.

## Package measurements

| Measurement | Result |
|---|---:|
| Emitted files | 115 |
| Total emitted-file bytes | 109,034,920 bytes |
| Deterministic Chrome zip | 23,750,471 bytes (23.75 MB decimal) |
| Zip SHA-256 | `a6a5b8b3599277253bbe8b18364c2af19beb953448de1b045cee8479b9deebf3` |
| Production dependency license entries | 89 unique name/version pairs |
| Permissions | `offscreen` only |

`scripts/package-release.mjs` sorts archive paths, strips extra ZIP metadata,
and normalizes file timestamps to 1980-01-01. Two consecutive packaging runs
produced the same byte count and SHA-256 above. A clean-checkout rerun is still
required after the release commit exists.

All four vendored clangd/resource hashes match the phase 2 provenance record.
The package includes `THIRD_PARTY_NOTICES.md`, `PRIVACY.md`, the full LLVM and
TypeFox license texts, and a versioned license/metadata file for each production
npm package.

## Store package and listing material

| Item | Result |
|---|---|
| Manifest name / version | PASS — final 49-character name, v1.0.0 |
| Short description | PASS — 115/132 characters |
| Icons | PASS — 16/24/32/48/96/128 emitted; 128 has 16px transparent padding around 96px artwork |
| Informational popup | PASS — no settings, storage, or extra permissions |
| Privacy policy and data disclosures | PREPARED — packaged and archived; public URL blocked |
| Third-party notices | PASS — packaged with provenance and runtime licenses |
| Distribution decision | CLOSED — single extension; 23.75 MB archive makes a C++ pack split unjustified for v1 |
| Listing copy / reviewer notes | PREPARED in `docs/store/` |
| Small promo tile | PASS — `docs/store/assets/promo-small.png`, 440×280 |
| Real screenshots | BLOCKED — final build cannot be exercised in production Chrome in this session |
| Name availability | UNCONFIRMED — public search found no exact listing, but only the CWS dashboard can confirm submission availability |
| CWS submission / review | BLOCKED — no production Chrome/CWS dashboard is available |

The configured homepage is `https://leetsense.dev` and the CWS privacy URL is
`https://leetsense.dev/privacy`. The domain did not resolve from the release
environment on 2026-07-16, so both URLs require a public signed-out check before
submission and `/privacy` must display the packaged policy.

## Ship-time fact sweep

| Fact | Result |
|---|---|
| `browser-basedpyright` publication | PASS — npm `latest` is the pinned 1.39.9; registry metadata modified 2026-07-14 |
| Chrome minimum version | PASS (API basis) — `runtime.getContexts()` is Chrome 116+, so `minimum_chrome_version: 116` matches the first required API version |
| LeetCode problem-page CSP / COOP / COEP | BLOCKED — direct requests receive a Cloudflare challenge whose headers do not describe the problem application; production Chrome unavailable |
| Monaco version / `lc-monaco` loader | BLOCKED — last valid project evidence is 0.55.3; final production-Chrome confirmation unavailable |
| Console-noise sweep | BLOCKED — requires page, offscreen, and service-worker consoles in production Chrome |
| Failure paths / duplicate suggestions | BLOCKED live; invalidation, protocol, lifecycle, and model-kind paths retain automated/static coverage |

## QA matrix

These are unaccepted ship risks, not silent skips.

| Environment | Result | Missing evidence |
|---|---|---|
| Chrome stable, macOS | BLOCKED | Final Python/TS/C++ smoke, consoles, worker memory, teardown, warm completion latency |
| Chrome stable, Windows | BLOCKED | Full smoke and Windows worker/path behavior |
| Chrome 116 floor | BLOCKED live / PASS API basis | Boot plus one feature per language on Chrome 116 |
| 8 GB low-RAM machine | BLOCKED | C++ usability, crash behavior, active/post-teardown resident memory |
| Fresh profile, first install | BLOCKED | Cold-start console and feature-arrival timing |

Phase 1.1 and phase 2 verification records use `BLOCKED` for the same final
Chrome rows; there are no ambiguous open-state placeholders.

The workspace's `.gitignore` keeps the broader internal `docs/*` tree ignored,
with narrow exceptions for the Phase 3 release records, updated phase-status
files, and `docs/store/` archive so a normal release commit includes them.

## Remaining release sequence

1. Publish `https://leetsense.dev` and the current policy at `/privacy`, then
   verify both URLs as a signed-out visitor.
2. Load the deterministic v1.0.0 archive in production Chrome and complete the
   macOS, Chrome 116, fresh-profile, memory/latency, console, teardown, failure-
   path, and duplicate-suggestion checks.
3. Run the Windows and 8 GB rows, or obtain explicit human ship-risk acceptance.
4. Capture the four real 1280×800 screenshots listed in
   `docs/store/listing.md`.
5. From the release commit, run `npm ci`, `npm run check`, and `npm run zip` in a
   clean checkout; update this record only if the measured archive changes.
6. Upload the archive/assets, paste the archived listing/disclosures/reviewer
   notes, and submit to CWS review. Track any resubmission here.
7. Tag the exact accepted/submitted commit `v1.0.0`; do not tag an unsubmitted
   worktree.
