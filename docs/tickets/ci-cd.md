# CI/CD Implementation Tickets

**Spec:** `docs/specs/ci-cd-spec.md`
**Status:** approved 2026-08-11; implementation in progress

---

## CICD-1 — Pull-request and main CI

- Add the least-privilege `CI` GitHub Actions workflow.
- Pin checkout, Node, and Deno setup actions to exact commits.
- Run `npm ci` followed by `npm run check` on Ubuntu 24.04 with a bounded
  timeout and superseded-run cancellation.
- Add a static Vitest contract covering only security- and behavior-critical
  workflow properties.

**Gate:** workflow YAML parses; focused workflow test passes.

## CICD-2 — Chrome Web Store API v2 publisher

- Add `scripts/publish-chrome-web-store.mjs` with injected configuration,
  injectable `fetch`/sleep seams, and a CLI entrypoint.
- Validate inputs, upload the ZIP, poll only an explicit in-progress result,
  fail closed on unknown/failed states, and submit with blocking warnings.
- Add focused Vitest coverage for success, polling, terminal/API failure, and
  configuration failure.

**Gate:** publisher tests pass without network credentials or live mutation.

## CICD-3 — Approval-gated release deployment

- Extend `.github/workflows/release.yml` with a `deploy_chrome` job after the
  existing GitHub Release job.
- Download the exact release ZIP, authenticate with pinned
  `google-github-actions/auth`, and call the v2 publisher.
- Use only the protected `chrome-web-store` environment for deployment inputs
  and approval.
- Extend the release-workflow static test.

**Gate:** release workflow tests prove ordering, exact artifact reuse,
least-privilege OIDC, protected environment use, and no long-lived credential.

## CICD-4 — Documentation and local release verification

- Update `README.md` with CI/CD behavior, required environment variables,
  release approval, and retry semantics.
- Run focused tests, the complete `npm run check`, and deterministic `npm run
  zip`; record evidence in `docs/specs/ci-cd-verification.md`.

**Gate:** every local acceptance gate passes and the existing user changes are
preserved.

## CICD-5 — Keyless Google and GitHub setup

- Use Helium to create/verify the Google Cloud service account, enable the CWS
  API, and grant the service account access to the CWS publisher.
- Configure repository-scoped workload identity federation without a JSON key.
- Create the protected GitHub environment, required reviewer, and non-secret
  deployment variables.

**Gate:** GitHub can mint a short-lived scoped token for the service account;
no service-account key or refresh token exists in repository settings.

## CICD-6 — Publish and live CI verification

- Commit only CI/CD-owned files, preserving unrelated local modifications.
- Push through the repository's personal SSH identity.
- Observe the live `CI` workflow to terminal success, then require its status
  check on `main`.
- Do not create a release tag or submit v1.2.1 to CWS without the separate
  release decision represented by the protected environment approval.

**Gate:** live CI is green and `main` enforces the required check.
