import { access, readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

import { readReleaseVersion } from './release-version.mjs';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, '.output/chrome-mv3');
const manifest = JSON.parse(await readFile(resolve(output, 'manifest.json'), 'utf8'));
const releaseVersion = await readReleaseVersion(root);

const expected = {
  name: 'LeetSense: VS Code-like Autocomplete & IntelliSense for LeetCode',
  description:
    'LeetCode autocomplete and IntelliSense for Python, C++, JavaScript, and TypeScript.',
  homepageUrl: 'https://leetsense.dev',
};

assert(manifest.name === expected.name, `Unexpected extension name: ${manifest.name}`);
assert(
  manifest.version === releaseVersion,
  `Built manifest version ${manifest.version} does not match package version ${releaseVersion}`,
);
assert(manifest.description === expected.description, 'Unexpected extension description');
assert(manifest.description.length <= 132, 'Description exceeds 132 characters');
assert(manifest.homepage_url === expected.homepageUrl, 'Unexpected homepage URL');
assert(
  JSON.stringify(manifest.permissions) === JSON.stringify(['offscreen']),
  `Expected only the offscreen permission, got ${JSON.stringify(manifest.permissions)}`,
);
assert(!manifest.host_permissions, 'Host permissions must not be declared');
assert(!manifest.optional_permissions, 'Optional permissions must not be declared');
assert(!manifest.web_accessible_resources, 'Web-accessible resources must not be declared');
assert(manifest.minimum_chrome_version === '116', 'Unexpected Chrome version floor');
assert(manifest.action?.default_popup === 'popup.html', 'Informational popup is missing');
assert(manifest.content_scripts?.length === 2, 'Expected exactly two content scripts');
for (const contentScript of manifest.content_scripts) {
  assert(
    JSON.stringify(contentScript.matches) ===
      JSON.stringify(['https://leetcode.com/problems/*']),
    `Unexpected content-script scope: ${JSON.stringify(contentScript.matches)}`,
  );
}

for (const size of ['16', '32', '48', '128']) {
  assert(manifest.icons?.[size], `Manifest icon ${size}px is missing`);
  const icon = await readFile(resolve(output, manifest.icons[size]));
  const { width, height, colorType } = parsePng(icon);
  assert(width === Number(size) && height === Number(size), `${size}px icon has wrong dimensions`);
  if (size === '128') {
    assert(colorType === 4 || colorType === 6, '128px store icon must have an alpha channel');
  }
}

const requiredFiles = [
  'THIRD_PARTY_NOTICES.md',
  'PRIVACY.md',
  'popup.html',
  'licenses/npm/INDEX.md',
  'licenses/LLVM-LICENSE.txt',
  'licenses/TypeFox-LICENSE.txt',
  'pyright/pyright.worker.js',
  'clangd/clangd.js',
  'clangd/clangd.wasm',
  'clangd/clangd.worker.mjs',
  'clangd/clang-resource-headers.pack.gz',
];
for (const path of requiredFiles) await access(resolve(output, path));

const expectedHashes = new Map([
  ['clangd/clangd.js', '54def94a3e4f52e78434c9837c614e4cda52bb369dfee69bc514c9e4cd871812'],
  ['clangd/clangd.wasm', '6ab3801712c12703855afec9a71e24f93a2011c607ae0758d901650cde8989d6'],
  ['clangd/clangd.worker.mjs', '1cc2a32ec98449aad387610bcacb0ec62601b2187223e851e7dd2798fe7bde70'],
  ['clangd/clang-resource-headers.pack.gz', 'cdf7b51f2d750c45724eca2710dd4dbd02da83745f0a3b505f77cf5dfd0ca803'],
]);
for (const [path, expectedHash] of expectedHashes) {
  const bytes = await readFile(resolve(output, path));
  const actualHash = createHash('sha256').update(bytes).digest('hex');
  assert(actualHash === expectedHash, `${path} provenance hash mismatch`);
}

const licenseFiles = await readdir(resolve(output, 'licenses/npm'));
assert(licenseFiles.length > 1, 'Bundled npm license texts are missing');

const emittedBytes = await directorySize(output);
console.log(
  JSON.stringify(
    {
      status: 'PASS',
      version: releaseVersion,
      emittedBytes,
      productionLicenseFiles: licenseFiles.length - 1,
      permissions: manifest.permissions,
      hostPermissions: manifest.host_permissions ?? [],
      webAccessibleResources: manifest.web_accessible_resources ?? [],
    },
    null,
    2,
  ),
);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function parsePng(bytes) {
  const signature = '89504e470d0a1a0a';
  assert(bytes.subarray(0, 8).toString('hex') === signature, 'Icon is not a PNG');
  assert(bytes.subarray(12, 16).toString('ascii') === 'IHDR', 'PNG IHDR is missing');
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  };
}

async function directorySize(path) {
  let total = 0;
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const entryPath = resolve(path, entry.name);
    total += entry.isDirectory()
      ? await directorySize(entryPath)
      : (await stat(entryPath)).size;
  }
  return total;
}
