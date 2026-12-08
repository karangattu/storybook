import { createHash } from 'node:crypto';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../app/', import.meta.url));
const dist = fileURLToPath(new URL('../dist/', import.meta.url));

export async function buildPwa(source = app, output = dist) {
  const entries = await readdir(source, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile())
    .map((entry) => relative(source, join(entry.parentPath, entry.name)))
    .sort();
  const hash = createHash('sha256');
  for (const file of files) {
    const bytes = await readFile(join(source, file));
    hash.update(JSON.stringify([file, bytes.length])).update(bytes);
  }
  const version = hash.digest('hex').slice(0, 16);
  const worker = await readFile(join(source, 'sw.js'), 'utf8');
  const placeholder = "const version = 'dev';";
  if (!worker.includes(placeholder)) throw new Error('Missing service worker version placeholder');

  await rm(output, { recursive: true, force: true });
  await cp(source, output, { recursive: true });
  await writeFile(join(output, 'sw.js'), worker.replace(placeholder, `const version = '${version}';`));
  return version;
}

if (import.meta.main) console.log(`Packaged PWA with offline cache version ${await buildPwa()}`);
