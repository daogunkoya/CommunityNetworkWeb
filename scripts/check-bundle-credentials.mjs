import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const patterns = [
  /Login with Test Account/i,
  /john@example\.com/i,
  /mobile@test\.com/i,
  /signIn\(\s*['"][^'"]+['"]\s*,\s*['"][^'"]+['"]\s*\)/,
];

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
    const text = readFileSync(file, 'utf8');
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
