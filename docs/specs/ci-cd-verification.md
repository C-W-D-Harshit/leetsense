# CI/CD Verification

**Date:** 2026-08-11
**Spec:** `docs/specs/ci-cd-spec.md`
**Status:** local implementation complete; live CI and keyless cloud setup pending

## Automated evidence

| Gate | Result | Evidence |
|---|---|---|
| CI/release/CWS focused tests | PASS | 3 files, 11 tests |
| Complete Vitest suite | PASS | 16 files, 80 tests |
| Release version consistency | PASS | canonical version `1.2.1` |
| clangd acceptance | PASS | 32 completions; semantic members, hover, signature help, and diagnostics passed |
| TypeScript | PASS | `tsc --noEmit` |
| Production build | PASS | WXT 0.20.27, Chrome MV3, 109,055,737 emitted bytes |
| Release audit | PASS | 89 license files; only `offscreen`; no host permissions or web-accessible resources |
| Deterministic package | PASS | 115 files; 23,756,746 bytes; SHA-256 `f073af8b9fb81071ca6426a5c905dcb9faba948ff29c0dff71c3de4181eec63d` |
| Diff hygiene | PASS | `git diff --check` |

Commands:

```sh
npx vitest run tests/ci-workflow.test.ts tests/chrome-web-store-publish.test.ts tests/release-workflow.test.ts
npm run compile
npm run check
npm run zip
git diff --check
```

## Implemented controls

- PR and `main` CI run the repository's complete release gate with pinned
  actions, read-only contents permission, bounded runtime, exact dependencies,
  and superseded-run cancellation.
- GitHub Release publication remains isolated from Chrome deployment.
- Chrome deployment downloads the exact versioned GitHub Release ZIP and runs
  only after approval in the `chrome-web-store` environment.
- Only the deployment job has `id-token: write`.
- The API v2 client blocks validation warnings, polls only explicit asynchronous
  uploads, bounds polling, never retries submission, and fails closed on
  terminal/unknown states.
- No workflow accepts a service-account JSON key, OAuth client secret, or
  refresh token.

## Live gates

| Gate | Status | Notes |
|---|---|---|
| Google service account | PENDING | Helium opened Google Cloud, but Computer Use exposed no page controls or screenshot; no security-sensitive click was guessed |
| Workload identity federation | PENDING | Configure after service-account creation |
| CWS publisher access | PENDING | Requires the service-account email and publisher dashboard action |
| Protected GitHub environment/variables | PENDING | Configure after Google identifiers are known |
| Live GitHub CI | PENDING | Requires focused commit and push |
| Required `main` check | PENDING | Configure after the first successful `CI / Verify release gates` run exists |
| First protected tag deployment | PENDING | Intentionally deferred to the next separately approved release tag |
