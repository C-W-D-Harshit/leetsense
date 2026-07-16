import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile, readdir, rm, stat, utimes } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outputDirectory = resolve(root, '.output/chrome-mv3');
const archivePath = resolve(root, '.output/leet-sense-1.0.0-chrome.zip');
const fixedTime = new Date('1980-01-01T00:00:00.000Z');
const files = await collectFiles(outputDirectory);

for (const file of files) await utimes(file, fixedTime, fixedTime);
await rm(archivePath, { force: true });

const zip = spawnSync(
  'zip',
  [
    '-X',
    '-9',
    '-q',
    archivePath,
    ...files.map((file) => relative(outputDirectory, file)),
  ],
  { cwd: outputDirectory, encoding: 'utf8' },
);
if (zip.status !== 0) {
  throw new Error(zip.stderr || zip.stdout || `zip exited with ${zip.status}`);
}

const bytes = await readFile(archivePath);
console.log(
  JSON.stringify(
    {
      archive: relative(root, archivePath),
      bytes: (await stat(archivePath)).size,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      files: files.length,
      normalizedTimestamp: fixedTime.toISOString(),
    },
    null,
    2,
  ),
);

async function collectFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files.sort();
}
