# CI/CD Spec — Verified Changes and Chrome Web Store Delivery

**Status:** approved 2026-08-11
**Depends on:** deterministic Chrome package and tag-driven GitHub Release
**Blocks:** automated Chrome Web Store updates
**Reference docs:** `README.md`, `.github/workflows/release.yml`, `docs/specs/phase-3.2-spec.md`

---

## 1. Objective

Every proposed or merged change must run LeetSense's complete release gate on
GitHub. An approved exact-version tag must continue to publish the deterministic
Chrome ZIP and checksum as a GitHub Release, then offer a separately approved,
auditable path that uploads that exact ZIP to the Chrome Web Store API v2 and
submits it for review.

The deployment path must not store a service-account JSON key or a human OAuth
refresh token in GitHub. GitHub Actions obtains a short-lived Google access
token through workload identity federation, and only the protected deployment
job receives `id-token: write`.

## 2. Baseline

- `.github/workflows/release.yml` runs on exact-looking `v*.*.*` tags, verifies
  the tag against `package.json`, runs `npm run check`, packages the Chrome ZIP,
  prepares curated notes, and creates a GitHub Release.
- No workflow runs for pull requests or pushes to `main`.
- `main` has no required status checks or branch protection.
- Chrome Web Store upload and submission are manual.

## 3. Non-goals

- Creating the first Chrome Web Store listing or filling its listing/privacy
  forms; those remain one-time dashboard work.
- Automatically creating tags or incrementing the package version.
- Firefox, Edge, Safari, npm, or self-hosted distribution.
- Automatically bypassing production-Chrome QA, Chrome Web Store review, or a
  human release decision.
- Storing Google service-account keys, OAuth client secrets, or refresh tokens.

## 4. Deliverables

### D1 — Pull-request and main-branch CI

- Add `.github/workflows/ci.yml` for pull requests targeting `main` and pushes
  to `main`.
- Use Ubuntu 24.04, Node 24, Deno 2.7.14, `npm ci`, and `npm run check`.
- Pin third-party actions to exact commit SHAs, use `contents: read`, disable
  persisted checkout credentials, cap runtime, and cancel superseded runs for
  the same branch or pull request.
- Configure the resulting verification check as required for `main` once the
  workflow has completed successfully at least once.

### D2 — Chrome Web Store API v2 client

- Add a dependency-free Node script that accepts a short-lived access token,
  publisher ID, extension ID, and exact ZIP path through environment variables.
- Upload to
  `https://chromewebstore.googleapis.com/upload/v2/publishers/{publisher}/items/{extension}:upload`.
- If the upload is asynchronous, poll `fetchStatus` until it succeeds or reaches
  a bounded timeout. Fail closed for failed, missing, unknown, malformed, or
  timed-out upload states.
- Submit the uploaded revision through the v2 `publish` endpoint with warnings
  treated as blocking. Chrome Web Store review remains authoritative.
- Log only item/version/state metadata; never log tokens or package contents.

### D3 — Approval-gated deployment job

- Preserve GitHub Release publication as the first release job.
- Add a second job that depends on the GitHub Release, downloads the exact
  versioned ZIP from that release, authenticates to Google through GitHub OIDC,
  and invokes D2.
- Attach only this job to the protected `chrome-web-store` GitHub environment.
  The environment must require a human reviewer.
- Grant only `contents: read` and `id-token: write`; the GitHub Release job keeps
  its existing scoped `contents: write` permission.

### D4 — Keyless Google/GitHub configuration

- In Google Cloud: enable the Chrome Web Store API v2, create one purpose-named
  service account, add it to the Chrome Web Store publisher, and create a
  repository-scoped workload identity provider for
  `C-W-D-Harshit/leetsense`.
- In GitHub: configure non-secret environment variables for the workload
  identity provider, service-account email, publisher ID, and extension ID.
- Do not create or upload a service-account JSON key.

### D5 — Documentation and evidence

- Document CI, tag release, deployment approval, required variables, and the
  failure/retry model in `README.md`.
- Add focused tests for the CI workflow, release deployment job, and API client.
- Record local and live workflow evidence in
  `docs/specs/ci-cd-verification.md`.

## 5. Safety and failure semantics

- A failing CI gate blocks merge once branch protection is enabled.
- A GitHub Release can succeed while Chrome deployment waits for approval or
  fails; rerunning only the deployment job must not rebuild or replace assets.
- The CWS client never retries `publish`; it retries only status reads for an
  upload that explicitly reports in-progress.
- The deployed archive is downloaded by its exact versioned filename from the
  just-created GitHub Release. Wildcard selection is forbidden.
- Warnings from CWS validation fail the submission instead of being silently
  ignored.
- Workflow code never prints credentials and never persists cloud credentials
  after the job.

## 6. Acceptance criteria

1. CI YAML parses and its static test proves exact triggers, permissions,
   runtimes, pinned actions, concurrency, and complete release gate.
2. API-client tests prove successful upload/publish, asynchronous polling,
   terminal upload failure, HTTP failure, and missing configuration.
3. Release-workflow tests prove GitHub Release precedes CWS deployment, only the
   deployment job has OIDC permission/environment access, and the exact release
   ZIP is reused.
4. `npm test`, `npm run compile`, `npm run test:clangd`, `npm run build`,
   `npm run audit:release`, and `npm run zip` pass locally.
5. Google and GitHub configuration contains no long-lived service-account key.
6. A live GitHub CI run completes successfully and `main` requires its check.
7. The next approved tag creates the GitHub Release and pauses at the protected
   Chrome Web Store environment until a reviewer approves it.
