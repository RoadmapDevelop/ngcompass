#!/usr/bin/env node

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bgGreen: '\x1b[42m',
  bgRed: '\x1b[41m',
  bgCyan: '\x1b[46m',
  black: '\x1b[30m',
};
const paint = (text, ...codes) => `${codes.join('')}${text}${c.reset}`;
const w = (line = '') => process.stdout.write(`${line}\n`);

const REQUIRED_FIELDS = ['name', 'version', 'description', 'license'];
const REQUIRED_WORKERS = ['dist/execution-worker.js', 'dist/type-aware-worker.js'];
const EXPECTED_CLI_COMMANDS = [
  'init',
  'analyze',
  'config',
  'cache',
  'baseline',
  'rules',
  'circular',
  'graph',
  'complexity',
  'visualize',
];

function registersCommand(bundle, commandName) {
  return new RegExp(`command\\(["']${commandName}(?=["' ])`).test(bundle);
}

function collectExportTargets(exportsField) {
  const targets = [];
  if (!exportsField || typeof exportsField !== 'object') return targets;

  const visit = (subpath, value) => {
    if (typeof value === 'string') {
      if (!value.includes('*')) targets.push({ subpath, target: value });
      return;
    }
    if (value && typeof value === 'object') {
      for (const [condition, nested] of Object.entries(value)) {
        visit(`${subpath}[${condition}]`, nested);
      }
    }
  };

  for (const [subpath, value] of Object.entries(exportsField)) {
    visit(subpath, value);
  }
  return targets;
}

function getPackedFiles(pkgDir) {
  try {
    const npmCache = path.join(os.tmpdir(), `ngcompass-npm-cache-${process.pid}`);
    fs.mkdirSync(npmCache, { recursive: true });
    const output = execSync('npm pack --dry-run --json', {
      cwd: pkgDir,
      encoding: 'utf8',
      env: { ...process.env, npm_config_cache: npmCache },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    fs.rmSync(npmCache, { recursive: true, force: true });
    const parsed = JSON.parse(output);
    const entry = Array.isArray(parsed)
      ? parsed[0]
      : parsed?.files
        ? parsed
        : Object.values(parsed ?? {})[0];
    return (entry?.files ?? []).map((f) => f.path ?? f);
  } catch (err) {
    return { error: err.message };
  }
}

function validateRootPackage() {
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8').replace(/^\uFEFF/, ''));
  const failures = [];

  if (pkg.private === true) {
    failures.push('root package.json must have "private": false for publishing');
  }

  for (const field of REQUIRED_FIELDS) {
    if (!pkg[field]) failures.push(`missing required field: "${field}"`);
  }

  for (const field of ['main', 'module', 'types', 'schematics']) {
    if (typeof pkg[field] === 'string') {
      const target = path.join(ROOT, pkg[field]);
      if (!fs.existsSync(target)) {
        failures.push(`"${field}" points to non-existent file: ${pkg[field]}`);
      }
    }
  }

  if (!pkg.exports || typeof pkg.exports !== 'object') {
    failures.push('missing "exports" map in root package.json');
  } else {
    for (const { subpath, target } of collectExportTargets(pkg.exports)) {
      const fullPath = path.join(ROOT, target);
      if (!fs.existsSync(fullPath)) {
        failures.push(`exports ${subpath} → "${target}" does not exist`);
      }
    }
  }

  if (!pkg.bin?.ngcompass) {
    failures.push('missing bin["ngcompass"] entry');
  } else {
    const binPath = pkg.bin.ngcompass;
    const fullBinPath = path.join(ROOT, binPath);
    if (!fs.existsSync(fullBinPath)) {
      failures.push(`bin["ngcompass"] → "${binPath}" does not exist`);
    } else {
      const bundle = fs.readFileSync(fullBinPath, 'utf8');
      if (!bundle.startsWith('#!/usr/bin/env node')) {
        failures.push(`${binPath} must start with "#!/usr/bin/env node" shebang`);
      }
      for (const cmd of EXPECTED_CLI_COMMANDS) {
        if (!registersCommand(bundle, cmd)) {
          failures.push(
            `shipped CLI bundle (${binPath}) does not register the "${cmd}" command`
          );
        }
      }
    }
  }

  for (const workerRel of REQUIRED_WORKERS) {
    if (!fs.existsSync(path.join(ROOT, workerRel))) {
      failures.push(`required worker bundle missing: ${workerRel}`);
    }
  }

  const allDeps = {
    ...pkg.dependencies,
    ...pkg.peerDependencies,
    ...pkg.devDependencies,
  };
  for (const dep of Object.keys(allDeps)) {
    if (dep.startsWith('@ngcompass/')) {
      failures.push(`legacy workspace dependency "${dep}" must not appear in root package.json`);
    }
  }

  const packed = getPackedFiles(ROOT);
  if (packed.error) {
    failures.push(`npm pack --dry-run failed: ${packed.error}`);
  } else {
    const BAD_PATTERNS = [
      { re: /^src\//, label: 'source directory file' },
      { re: /^tests?\//, label: 'test directory file' },
      { re: /^docs\//, label: 'docs directory file' },
      { re: /^scripts\//, label: 'scripts directory file' },
      { re: /\.(spec|test)\.(ts|js|cjs|mjs)$/, label: 'spec/test file' },
      { re: /tsconfig.*\.json$/, label: 'tsconfig' },
    ];
    const ALLOWED_PREFIXES = ['dist/', 'schematics/', 'package.json', 'README.md', 'LICENSE'];

    for (const file of packed) {
      for (const { re, label } of BAD_PATTERNS) {
        if (re.test(file)) {
          failures.push(`tarball includes ${label}: ${file}`);
        }
      }
      if (!ALLOWED_PREFIXES.some((prefix) => file === prefix || file.startsWith(prefix))) {
        failures.push(`tarball includes unexpected top-level file: ${file}`);
      }
    }

    if (!packed.some((f) => f === 'dist/cli.js')) {
      failures.push('tarball does not include dist/cli.js');
    }
    if (!packed.some((f) => f.startsWith('schematics/'))) {
      failures.push('tarball does not include schematics/');
    }
  }

  return { pkg, failures };
}

function run() {
  w('');
  w(
    `  ${paint(' PKG VALIDATE ', c.bgCyan, c.black, c.bold)}  ${paint('Single-package pre-publish validation', c.bold)}`
  );
  w(paint(`  ${ROOT}`, c.dim));
  w('');

  const { pkg, failures } = validateRootPackage();
  const ok = failures.length === 0;
  const icon = ok ? paint(' ❯ ', c.green) : paint(' ✗ ', c.red, c.bold);
  const label = ok
    ? paint(`${pkg.name}  ${paint(pkg.version ?? '', c.dim)}`, c.dim)
    : paint(`${pkg.name}  ${paint(pkg.version ?? '', c.dim)}`, c.bold);

  w(`  ${icon}${label}`);
  if (!ok) {
    for (const f of failures) {
      w(paint(`       → ${f}`, c.red));
    }
  }

  w('');
  w(paint('  ─────────────────────────────────────────────────', c.dim));
  w('');

  if (ok) {
    w(
      `  ${paint(' PASS ', c.bgGreen, c.black, c.bold)}  ${paint(`${pkg.name}@${pkg.version} is ship-ready`, c.green, c.bold)}`
    );
  } else {
    w(
      `  ${paint(' FAIL ', c.bgRed, c.black, c.bold)}  ${paint(`${failures.length} validation issue(s) found`, c.red, c.bold)}`
    );
    w('');
    w(paint('  Fix the issues above before publishing.', c.yellow));
  }

  w('');
  process.exit(ok ? 0 : 1);
}

run();
