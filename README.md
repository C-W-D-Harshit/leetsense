# LeetSense

VS Code-like IntelliSense for LeetCode, powered by real language engines that
run entirely in Chrome.

LeetSense adds semantic completions, hover documentation, signature help, and
diagnostics to LeetCode's Monaco editor. There is no AI, account, backend,
telemetry, or source-code upload.

LeetSense is an independent open-source project. It is not affiliated with,
endorsed by, or sponsored by LeetCode.

## Language support

| Language | Engine | Features |
|---|---|---|
| Python 3 | browser-basedpyright | Completions, hover, signatures, diagnostics |
| JavaScript / TypeScript | LeetCode's bundled TypeScript service | Syntax diagnostics, TypeScript type diagnostics, judge ambient types |
| C++ | clangd 18 WebAssembly + libc++ headers | Semantic STL completions, hover, signatures, diagnostics |

LeetCode's `ListNode`, `TreeNode`, and common `Node` shapes are understood by
the language integrations.

## Install

The Chrome Web Store release is awaiting its final production-Chrome QA and
store review. To test the release candidate locally:

1. Run `npm ci` and `npm run build`.
2. Open `chrome://extensions`, enable Developer mode, and choose **Load
   unpacked**.
3. Select `.output/chrome-mv3`.
4. Open a LeetCode problem. LeetSense starts automatically. The toolbar popup
   is informational; there are no settings to configure.

## Privacy

All analysis happens locally. LeetSense does not collect, retain, or transmit
code or user data and makes no remote requests. See [PRIVACY.md](PRIVACY.md).

## Resource use and limitations

- C++ support bundles a large clangd WebAssembly binary. The engine starts only
  when a C++ editor is active and shuts down five minutes after the last C++
  session becomes idle.
- Java is not supported in v1. It is demand-gated for a later phase.
- LeetSense supports Monaco problem editors on `leetcode.com`; CodeMirror,
  `leetcode.cn`, and non-problem pages are out of scope for v1.
- Chrome 116 or newer is required.

## Development

```sh
npm ci
npm test
npm run check
npm run zip
```

`npm run check` runs unit tests, the real clangd WebAssembly acceptance harness,
strict TypeScript, the production build, and the release-package audit. The
build also archives every production dependency license in the extension.

For a release bump, update the package and lockfile together, then run the full
gate and package the exact build:

```sh
npm version patch --no-git-tag-version
npm run check
npm run zip
```

Use `minor`, `major`, or an explicit version in place of `patch` as needed.
`package.json` is the canonical version source; WXT's manifest, the release
audit, and the deterministic archive filename derive from it. Update the
Unreleased changelog heading only after the target version and release date are
known.

Pushing an approved exact tag such as `v1.2.0` runs the same gates on GitHub
Actions and publishes a GitHub Release containing the Chrome ZIP and its
SHA-256 checksum. The tag must exactly match `package.json`; malformed or
mismatched tags fail before publishing. Chrome Web Store upload and rollout
remain separate manual steps.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled software and
provenance.

## Contributing

Bug reports and focused contributions are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Please report
security vulnerabilities through the private process in
[SECURITY.md](SECURITY.md), not in a public issue.

## License

LeetSense's original source code is available under the [MIT License](LICENSE).
Bundled language engines, headers, libraries, and other third-party components
remain under their respective licenses described in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
