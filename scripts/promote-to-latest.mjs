#!/usr/bin/env node

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const c = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
};

function readRootPkg() {
  const pkgPath = path.join(ROOT, 'package.json');
  return JSON.parse(fs.readFileSync(pkgPath, 'utf8').replace(/^\uFEFF/, ''));
}

const pkg = readRootPkg();

if (pkg.private === true || !pkg.name || !pkg.version) {
  console.error(`${c.red}Root package.json is not publishable.${c.reset}`);
  process.exit(1);
}

const spec = `${pkg.name}@${pkg.version}`;
console.log(`${c.cyan}Promoting ${spec} to "latest" dist-tag...${c.reset}\n`);
process.stdout.write(`  ${c.dim}→${c.reset} npm dist-tag add ${spec} latest ... `);

try {
  execSync(`npm dist-tag add ${spec} latest`, {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  console.log(`${c.green}ok${c.reset}\n`);
  console.log(
    `${c.green}${pkg.name} now points "latest" at ${pkg.version}.${c.reset}`
  );
  process.exit(0);
} catch (err) {
  console.log(`${c.red}FAILED${c.reset}`);
  console.error(
    `${c.dim}    ${err.stderr?.toString().trim() || err.message}${c.reset}`
  );
  process.exit(1);
}
