import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const patterns = [
  /login\s*with\s*test\s*account/i,
  /john@example\.com/i,
  /mobile@test\.com/i,
  /signin\(\s*['"][^'"]+['"]\s*,\s*['"][^'"]+['"]\s*\)/i,
];

function normalizeBundle(source) {
  let text = source
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const joinDouble = /"([^"\\]*)"\s*\+\s*"([^"\\]*)"/g;
  const joinSingle = /'([^'\\]*)'\s*\+\s*'([^'\\]*)'/g;
  let previous;
  do {
    previous = text;
    text = text.replace(joinDouble, '"$1$2"').replace(joinSingle, "'$1$2'");
  } while (text !== previous);
  return text;
}

function filesIn(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesIn(path, found);
    else if (/\.(js|mjs|css|html)$/.test(name)) found.push(path);
  }
  return found;
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
  console.error('Usage: node scripts/check-bundle-credentials.mjs <bundle-directory>');
  process.exit(1);
}

let failed = false;
for (const root of roots) {
  for (const file of filesIn(root)) {
    const text = normalizeBundle(readFileSync(file, 'utf8'));
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        console.error(`Credential-like test login string in ${file} matched ${pattern}`);
        failed = true;
      }
    }
  }
}

if (failed) process.exit(1);
console.log('Bundle credential check passed');
