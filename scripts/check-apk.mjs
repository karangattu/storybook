import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const apk = process.argv[2];
if (!apk) throw new Error('Usage: node scripts/check-apk.mjs path/to/app.apk');

const app = fileURLToPath(new URL('../app/', import.meta.url));
const files = (await readdir(app, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
for (const entry of files) {
  const source = join(entry.parentPath, entry.name);
  const asset = `assets/${relative(app, source)}`;
  const packaged = execFileSync('unzip', ['-p', apk, asset], { maxBuffer: 32 * 1024 * 1024 });
  assert.ok(packaged.equals(await readFile(source)), `APK asset differs from the PWA: ${asset}`);
}
console.log(`Verified ${files.length} bundled Android assets against the web app.`);
