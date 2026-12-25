import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, constants as zlibConstants } from 'node:zlib';
import { spawnSync } from 'node:child_process';

const COMPRESSIBLE = /\.(js|css|html|svg|xml|txt|json|webmanifest)$/i;

function filesIn(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesIn(path, found);
    else found.push(path);
  }
  return found;
}

function hasBrotli() {
  const result = spawnSync('brotli', ['--version'], { encoding: 'utf8' });
  return result.status === 0;
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  console.error('Usage: node scripts/precompress-dist.mjs <bundle-directory>');
  process.exit(1);
}

const brotliAvailable = hasBrotli();
let gzipCount = 0;
let brotliCount = 0;

for (const root of roots) {
  for (const file of filesIn(root)) {
    if (!COMPRESSIBLE.test(file) || file.endsWith('.gz') || file.endsWith('.br')) continue;
    const source = readFileSync(file);
    if (source.length < 256) continue;
    writeFileSync(`${file}.gz`, gzipSync(source, { level: zlibConstants.Z_BEST_COMPRESSION }));
    gzipCount += 1;
    if (brotliAvailable) {
      const compressed = spawnSync('brotli', ['-f', '-q', '11', '-o', `${file}.br`, file], { encoding: 'utf8' });
      if (compressed.status === 0) brotliCount += 1;
    }
  }
}

console.log(`Precompressed ${gzipCount} files with gzip` + (brotliAvailable ? ` and ${brotliCount} with brotli` : ' (brotli CLI not available)'));
