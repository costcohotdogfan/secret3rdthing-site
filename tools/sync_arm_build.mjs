#!/usr/bin/env node
/**
 * tools/sync_arm_build.mjs — audit the A Reasonable Man web bundle and sync it into this site.
 *
 *   node tools/sync_arm_build.mjs --check     Audit only. Writes nothing. Exit 0 = safe to ship.
 *   node tools/sync_arm_build.mjs             Audit, then mirror the build into
 *                                             public/play/a-reasonable-man/game/ and verify the copy.
 *
 * Options
 *   --src <dir>      Build to ship. Default: $ARM_DIST, else ../a-reasonable-man/dist beside this repo.
 *   --dest <dir>     Where it lands. Default: public/play/a-reasonable-man/game.
 *   --no-guard       Do not add the canonical play-wrapper guard to the copied HTML entry pages.
 *   --allow-stale    Ship even if the build is older than the game source next to it.
 *   --force          Replace a non-empty --dest that this tool did not create.
 *   --top <n>        How many of the largest files to list (default 12).
 *   --json           Print the audit as JSON instead of the report.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MB = 1_000_000;
const GB = 1_000_000_000;

const FILE_HARD_LIMIT = 100 * MB;
const FILE_WARN_LIMIT = 50 * MB;
const PAGES_SITE_LIMIT = 1 * GB;
const PAGES_SITE_WARN = 0.8 * PAGES_SITE_LIMIT;
const REPO_RECOMMENDED_LIMIT = 1 * GB;

const REQUIRED_ENTRIES = ['index.html', 'act2.html', 'drive/dist/index.html'];
const MARKER_FILE = 's3t-sync.json';
const GUARD_ATTR = 'data-s3t-gate-guard';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SRC = process.env.ARM_DIST
  ? path.resolve(process.env.ARM_DIST)
  : path.resolve(REPO_ROOT, '..', 'a-reasonable-man', 'dist');
const DEFAULT_DEST = path.join(REPO_ROOT, 'public', 'play', 'a-reasonable-man', 'game');
const LAUNCH_CONFIG = path.join(REPO_ROOT, 'src', 'data', 'launch.ts');

function parseArgs(argv) {
  const opts = {
    check: false,
    src: DEFAULT_SRC,
    dest: DEFAULT_DEST,
    guard: true,
    allowStale: false,
    force: false,
    top: 12,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === undefined) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === '--check' || arg === '--dry-run') opts.check = true;
    else if (arg === '--src') opts.src = path.resolve(value());
    else if (arg === '--dest') opts.dest = path.resolve(value());
    else if (arg === '--no-guard') opts.guard = false;
    else if (arg === '--allow-stale') opts.allowStale = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--top') {
      opts.top = Number.parseInt(value(), 10);
      if (!Number.isInteger(opts.top) || opts.top < 1) throw new Error('--top needs a whole number above 0');
    } else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

const HELP = `Usage: node tools/sync_arm_build.mjs [--check] [--src <dir>] [--dest <dir>]
                                      [--no-guard] [--allow-stale] [--force] [--top <n>] [--json]

  --check        Audit only; write nothing. Exit code 0 means the build is safe to ship.
  (no --check)   Audit, then mirror the build into public/play/a-reasonable-man/game/.

Defaults
  --src   ${DEFAULT_SRC}
  --dest  ${DEFAULT_DEST}`;

const fmtInt = (n) => n.toLocaleString('en-US');
const fmtMB = (bytes) => `${(bytes / MB).toFixed(2)} MB`;
const fmtSize = (bytes) => `${fmtMB(bytes)} (${(bytes / 1024 / 1024).toFixed(2)} MiB)`;
const pct = (part, whole) => `${((part / whole) * 100).toFixed(1)}%`;

function walk(root) {
  const out = [];
  const stack = [''];
  while (stack.length) {
    const relDir = stack.pop();
    const absDir = path.join(root, relDir);
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      const abs = path.join(root, rel);
      if (entry.isSymbolicLink()) {
        out.push({ rel, abs, size: 0, mtimeMs: 0, symlink: true });
      } else if (entry.isDirectory()) {
        stack.push(rel);
      } else if (entry.isFile()) {
        const stat = fs.statSync(abs);
        out.push({ rel, abs, size: stat.size, mtimeMs: stat.mtimeMs, symlink: false });
      }
    }
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

function dirSize(root, skipAbs) {
  if (!fs.existsSync(root)) return 0;
  let total = 0;
  const skip = skipAbs ? path.resolve(skipAbs) : null;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    if (skip && path.resolve(dir) === skip) continue;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) stack.push(abs);
      else if (entry.isFile()) total += fs.statSync(abs).size;
    }
  }
  return total;
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.allocUnsafe(1 << 20);
    for (;;) {
      const read = fs.readSync(fd, buf, 0, buf.length, null);
      if (!read) break;
      hash.update(buf.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function git(cwd, args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    }).trim();
  } catch {
    return null;
  }
}

function htmlReferences(htmlRel, html) {
  const refs = [];
  const baseDir = path.posix.dirname(htmlRel);
  const add = (raw) => {
    const target = raw.trim();
    if (!target || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)) return;
    let clean = target.split('#')[0].split('?')[0];
    try {
      clean = decodeURIComponent(clean);
    } catch {
      /* keep as written */
    }
    if (!clean) return;
    const resolved = clean.startsWith('/')
      ? null
      : path.posix.normalize(baseDir === '.' ? clean : path.posix.join(baseDir, clean));
    refs.push({ raw: target, resolved });
  };

  const tagRe = /<(script|link|img|video|audio|source|iframe)\b[^>]*>/gi;
  for (const tag of html.match(tagRe) ?? []) {
    const attr = /\s(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    if (attr) add(attr[1] ?? attr[2] ?? attr[3] ?? '');
  }
  const importMap = /<script\b[^>]*type\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (importMap) {
    try {
      for (const target of Object.values(JSON.parse(importMap[1]).imports ?? {})) add(String(target));
    } catch {
      /* ignore malformed import map */
    }
  }
  const metaRefresh = /<meta\b[^>]*http-equiv\s*=\s*["']refresh["'][^>]*>/i.exec(html);
  if (metaRefresh) {
    const url = /url\s*=\s*([^"'>\s;]+)/i.exec(metaRefresh[0]);
    if (url) add(url[1]);
  }
  return refs;
}

function readGateConfig() {
  const fallback = { unlockKey: 's3t_arm_playtester_v1', gatePath: '/play/a-reasonable-man/', gameSrc: '', found: false };
  let text;
  try {
    text = fs.readFileSync(LAUNCH_CONFIG, 'utf8');
  } catch {
    return fallback;
  }
  const block = /export const ARM_PLAY\s*=\s*\{([\s\S]*?)\}\s*as const/.exec(text);
  if (!block) return fallback;
  const pick = (name) => new RegExp(`\\b${name}:\\s*'([^']+)'`).exec(block[1])?.[1];
  const unlockKey = pick('unlockKey');
  const gatePath = pick('path');
  const gameSrc = pick('gameSrc');
  if (!unlockKey || !gatePath) return fallback;
  return { unlockKey, gatePath, gameSrc: gameSrc ?? '', found: true };
}

/** Canonical play-wrapper guard: a direct visit to a raw build page goes to the play page (no email needed). */
function guardSnippet({ unlockKey, gatePath }) {
  const js =
    `(function(){var k=${JSON.stringify(unlockKey)},g=${JSON.stringify(gatePath)},readable=false,pass=false;` +
    `["localStorage","sessionStorage"].forEach(function(n){try{var s=window[n],d=JSON.parse(s.getItem(k)||"null");` +
    `readable=true;if(d&&d.v===1)pass=true}catch(e){}});if(pass||!readable)return;` +
    `try{window.stop()}catch(e){}try{window.top.location.replace(g)}catch(e){window.location.replace(g)}})();`;
  return `<script ${GUARD_ATTR}>/* Secret 3rd Thing canonical play-wrapper guard (tools/sync_arm_build.mjs) */${js}</script>`;
}

function injectGuard(html, snippet) {
  if (html.includes(GUARD_ATTR)) return html;
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) {
    const at = head.index + head[0].length;
    return `${html.slice(0, at)}\n  ${snippet}${html.slice(at)}`;
  }
  const doctype = /<!doctype[^>]*>/i.exec(html);
  if (doctype) {
    const at = doctype.index + doctype[0].length;
    return `${html.slice(0, at)}\n${snippet}${html.slice(at)}`;
  }
  return `${snippet}\n${html}`;
}

function audit(opts) {
  const findings = [];
  const note = (level, id, message, details = []) => findings.push({ level, id, message, details });
  const result = { src: opts.src, dest: opts.dest, findings, files: [], totalBytes: 0 };

  if (!fs.existsSync(opts.src) || !fs.statSync(opts.src).isDirectory()) {
    note('fail', 'source', `Build folder not found: ${opts.src}`);
    return result;
  }

  const files = walk(opts.src);
  const real = files.filter((f) => !f.symlink);
  const totalBytes = real.reduce((sum, f) => sum + f.size, 0);
  const byRel = new Map(real.map((f) => [f.rel, f]));
  result.files = real;
  result.totalBytes = totalBytes;
  result.fileCount = real.length;
  result.largest = [...real].sort((a, b) => b.size - a.size).slice(0, opts.top);

  const byExt = new Map();
  for (const f of real) {
    const ext = path.posix.extname(f.rel).toLowerCase() || '(none)';
    const row = byExt.get(ext) ?? { ext, files: 0, bytes: 0 };
    row.files += 1;
    row.bytes += f.size;
    byExt.set(ext, row);
  }
  result.byExt = [...byExt.values()].sort((a, b) => b.bytes - a.bytes);

  /* 1. required act entries */
  const missingEntries = REQUIRED_ENTRIES.filter((rel) => {
    const f = byRel.get(rel);
    return !f || f.size === 0;
  });
  if (missingEntries.length) {
    note('fail', 'entry', `Required entry page(s) missing or empty: ${missingEntries.join(', ')}`);
  } else {
    note('ok', 'entry', `All ${REQUIRED_ENTRIES.length} act entry pages present (${REQUIRED_ENTRIES.join(', ')}).`);
  }

  /* 2. commercial_ok in assets/LICENSES.json */
  const licensesFile = byRel.get('assets/LICENSES.json');
  if (!licensesFile) {
    note('fail', 'licenses', 'assets/LICENSES.json is missing from the build.');
  } else {
    try {
      const ledger = JSON.parse(fs.readFileSync(licensesFile.abs, 'utf8'));
      const cleared = new Map((ledger.assets ?? []).map((a) => [a.path, a.commercial_ok === true]));
      const uncleared = real
        .filter((f) => f.rel.startsWith('assets/') && f.rel !== 'assets/LICENSES.json' && !cleared.get(f.rel))
        .map((f) => f.rel);
      if (uncleared.length) {
        note('fail', 'licenses', `${uncleared.length} asset(s) not cleared as commercial_ok: true in assets/LICENSES.json.`, uncleared);
      } else {
        const assetCount = real.filter((f) => f.rel.startsWith('assets/') && f.rel !== 'assets/LICENSES.json').length;
        note('ok', 'licenses', `All ${assetCount} shipped image/media asset(s) cleared commercial_ok: true.`);
      }
    } catch (error) {
      note('fail', 'licenses', `Could not parse assets/LICENSES.json: ${error.message}`);
    }
  }

  /* 3. GitHub per-file limits */
  const overHard = real.filter((f) => f.size >= FILE_HARD_LIMIT);
  const overWarn = real.filter((f) => f.size >= FILE_WARN_LIMIT && f.size < FILE_HARD_LIMIT);
  const biggest = result.largest[0];
  if (overHard.length) {
    note('fail', 'file-size', `${overHard.length} file(s) are at or over the 100 MB per-file limit.`, overHard.map((f) => `${fmtMB(f.size)}  ${f.rel}`));
  } else {
    note('ok', 'file-size', `No file is at or over 100 MB. Largest: ${biggest ? `${fmtMB(biggest.size)} (${pct(biggest.size, FILE_HARD_LIMIT)} of the limit)` : 'n/a'}.`);
  }
  if (overWarn.length) {
    note('warn', 'file-size-warn', `${overWarn.length} file(s) are over 50 MB.`, overWarn.map((f) => `${fmtMB(f.size)}  ${f.rel}`));
  } else if (!overHard.length) {
    note('ok', 'file-size-warn', 'No file is over the 50 MB warning threshold.');
  }

  /* 4. GitHub Pages published-site limit */
  const publicDir = path.join(REPO_ROOT, 'public');
  const builtDir = path.join(REPO_ROOT, 'dist');
  const builtGameDir = path.join(builtDir, path.relative(publicDir, DEFAULT_DEST));
  const publicOther = dirSize(publicDir, DEFAULT_DEST);
  const builtOther = dirSize(builtDir, builtGameDir);
  const siteOther = Math.max(publicOther, builtOther);
  const projectedSite = siteOther + totalBytes;
  result.site = { otherBytes: siteOther, projectedBytes: projectedSite, limitBytes: PAGES_SITE_LIMIT };
  const siteLine = `Published site would be ${fmtMB(projectedSite)} = ${fmtMB(siteOther)} existing site + ${fmtMB(totalBytes)} game (${pct(projectedSite, PAGES_SITE_LIMIT)} of the 1 GB GitHub Pages limit).`;
  if (projectedSite >= PAGES_SITE_LIMIT) note('fail', 'pages-size', siteLine);
  else if (projectedSite >= PAGES_SITE_WARN) note('warn', 'pages-size', `${siteLine} Under the limit, but with little room left.`);
  else note('ok', 'pages-size', siteLine);

  const gitDirBytes = dirSize(path.join(REPO_ROOT, '.git'));
  const projectedRepo = gitDirBytes + totalBytes;
  result.repo = { gitDirBytes, projectedBytes: projectedRepo, limitBytes: REPO_RECOMMENDED_LIMIT };
  note(projectedRepo >= REPO_RECOMMENDED_LIMIT ? 'warn' : 'info', 'repo-size', `Repository history would grow from ${fmtMB(gitDirBytes)} to about ${fmtMB(projectedRepo)}.`);

  /* 5. gzipped footprint summary */
  const scripts = real.filter((f) => /\.(?:js|mjs|html|css|json|svg|txt)$/i.test(f.rel));
  const scriptRaw = scripts.reduce((sum, f) => sum + f.size, 0);
  const scriptGzip = scripts.reduce((sum, f) => sum + zlib.gzipSync(fs.readFileSync(f.abs), { level: 6 }).length, 0);
  result.bandwidth = { scriptFiles: scripts.length, scriptRawBytes: scriptRaw, scriptGzipBytes: scriptGzip };
  note('info', 'bandwidth', `Code and data (${fmtInt(scripts.length)} files, ${fmtMB(scriptRaw)}) gzip to about ${fmtMB(scriptGzip)}.`);

  /* 6. symlinks, case collisions, dotfiles */
  const symlinks = files.filter((f) => f.symlink);
  if (symlinks.length) note('fail', 'symlinks', `${symlinks.length} symlink(s) in the build.`, symlinks.map((f) => f.rel));

  const lower = new Map();
  for (const f of real) {
    const key = f.rel.toLowerCase();
    lower.set(key, [...(lower.get(key) ?? []), f.rel]);
  }
  const collisions = [...lower.values()].filter((names) => names.length > 1);
  if (collisions.length) note('fail', 'case-collision', `${collisions.length} name(s) differ only by letter case.`, collisions.map((n) => n.join('  <->  ')));

  const hidden = real.filter((f) => f.rel.split('/').some((part) => part.startsWith('.')));
  if (hidden.length) note('warn', 'hidden', `${hidden.length} hidden file(s) would be dropped by Pages upload.`, hidden.slice(0, 20).map((f) => f.rel));

  /* 7. HTML references resolve with exact case */
  const lowerToReal = new Map(real.map((f) => [f.rel.toLowerCase(), f.rel]));
  const htmlFiles = real.filter((f) => f.rel.toLowerCase().endsWith('.html'));
  const broken = [];
  let checkedRefs = 0;
  for (const page of htmlFiles) {
    for (const ref of htmlReferences(page.rel, fs.readFileSync(page.abs, 'utf8'))) {
      checkedRefs += 1;
      if (ref.resolved === null) broken.push(`${page.rel}: "${ref.raw}" is root-absolute`);
      else if (ref.resolved.startsWith('..')) broken.push(`${page.rel}: "${ref.raw}" points outside the build`);
      else if (!byRel.has(ref.resolved) && !real.some((f) => f.rel.startsWith(`${ref.resolved}/`))) {
        const wrongCase = lowerToReal.get(ref.resolved.toLowerCase());
        broken.push(wrongCase ? `${page.rel}: "${ref.raw}" matches ${wrongCase} only ignoring case` : `${page.rel}: "${ref.raw}" is not in the build`);
      }
    }
  }
  result.htmlPages = htmlFiles.map((f) => f.rel);
  if (broken.length) note('fail', 'html-refs', `${broken.length} broken reference(s) in HTML entry pages.`, broken);
  else note('ok', 'html-refs', `All ${checkedRefs} file references in ${htmlFiles.length} HTML page(s) resolve with exact case.`);

  /* 8. freshness vs source repo */
  const sourceRoot = path.dirname(opts.src);
  const looksLikeSource = fs.existsSync(path.join(sourceRoot, 'index.html')) && fs.existsSync(path.join(sourceRoot, 'act2.html'));
  const newest = real.reduce((max, f) => Math.max(max, f.mtimeMs), 0);
  result.builtAt = newest ? new Date(newest).toISOString() : null;
  if (looksLikeSource) {
    const stale = [];
    let compared = 0;
    for (const f of real) {
      const twin = path.join(sourceRoot, f.rel);
      let stat;
      try { stat = fs.statSync(twin); } catch { continue; }
      if (!stat.isFile()) continue;
      compared += 1;
      if (stat.size !== f.size) stale.push(f.rel);
      else if (stat.mtimeMs > f.mtimeMs && sha256(twin) !== sha256(f.abs)) stale.push(f.rel);
    }
    const commit = git(sourceRoot, ['rev-parse', '--short', 'HEAD']);
    const dirty = git(sourceRoot, ['status', '--porcelain', '--untracked-files=no']);
    result.source = {
      commit,
      uncommittedFiles: dirty === null ? null : dirty.split('\n').filter(Boolean).length,
      comparedFiles: compared,
      staleFiles: stale,
    };
    if (stale.length) {
      note(opts.allowStale ? 'warn' : 'fail', 'stale', `Build is older than source (${stale.length}/${fmtInt(compared)} files differ). Rebuild with \`node tools/package_web.mjs\`.`, stale.slice(0, 20));
    } else {
      note('ok', 'stale', `The build matches the game source next to it (${fmtInt(compared)} files compared).`);
    }
  } else {
    note('info', 'stale', 'No game source beside the build, so freshness was not checked.');
  }

  return result;
}

function assertSafeDest(dest, src, force) {
  const resolved = path.resolve(dest);
  const rel = path.relative(path.resolve(src), resolved);
  if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
    throw new Error('--dest must not be the build folder or inside it.');
  }
  if (path.parse(resolved).root === resolved) throw new Error('--dest must not be a drive root.');
  if (!fs.existsSync(resolved)) return;
  if (!fs.statSync(resolved).isDirectory()) throw new Error(`--dest exists and is not a folder: ${resolved}`);
  const existing = fs.readdirSync(resolved);
  if (existing.length && !existing.includes(MARKER_FILE) && !force) {
    throw new Error(`--dest is not empty and was not created by this tool (no ${MARKER_FILE}): ${resolved}`);
  }
}

function sync(opts, report, gate) {
  assertSafeDest(opts.dest, opts.src, opts.force);
  const incoming = `${opts.dest}.incoming`;
  fs.rmSync(incoming, { recursive: true, force: true });

  for (const f of report.files) {
    const target = path.join(incoming, f.rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(f.abs, target);
  }
  const mismatched = [];
  for (const f of report.files) {
    const target = path.join(incoming, f.rel);
    if (!fs.existsSync(target) || fs.statSync(target).size !== f.size || sha256(target) !== sha256(f.abs)) {
      mismatched.push(f.rel);
    }
  }
  if (mismatched.length) {
    fs.rmSync(incoming, { recursive: true, force: true });
    throw new Error(`Copy verification failed for ${mismatched.length} file(s), e.g. ${mismatched.slice(0, 5).join(', ')}`);
  }

  const guarded = [];
  if (opts.guard) {
    const snippet = guardSnippet(gate);
    for (const rel of report.htmlPages) {
      const target = path.join(incoming, rel);
      const before = fs.readFileSync(target, 'utf8');
      const after = injectGuard(before, snippet);
      if (after !== before) {
        fs.writeFileSync(target, after);
        guarded.push(rel);
      }
    }
  }

  const marker = {
    tool: 'tools/sync_arm_build.mjs',
    syncedAt: new Date().toISOString(),
    files: report.fileCount,
    bytes: report.totalBytes,
    builtAt: report.builtAt,
    sourceCommit: report.source?.commit ?? null,
    sourceUncommittedFiles: report.source?.uncommittedFiles ?? null,
    wrapperGuard: opts.guard
      ? { kind: 'canonical play-wrapper guard', unlockKey: gate.unlockKey, wrapperPath: gate.gatePath, pages: guarded }
      : null,
  };
  fs.writeFileSync(path.join(incoming, MARKER_FILE), `${JSON.stringify(marker, null, 2)}\n`);

  fs.rmSync(opts.dest, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(opts.dest), { recursive: true });
  fs.renameSync(incoming, opts.dest);

  return { guarded, marker };
}

const LEVEL_TAG = { ok: ' OK ', info: 'INFO', warn: 'WARN', fail: 'FAIL' };

function printReport(report, opts) {
  const line = '-'.repeat(78);
  console.log(line);
  console.log('A Reasonable Man build audit for GitHub Pages');
  console.log(line);
  console.log(`Build:   ${report.src}`);
  console.log(`Lands:   ${report.dest}`);
  if (report.fileCount === undefined) {
    for (const f of report.findings) console.log(`[${LEVEL_TAG[f.level]}] ${f.message}`);
    return;
  }
  console.log(`Files:   ${fmtInt(report.fileCount)}`);
  console.log(`Total:   ${fmtInt(report.totalBytes)} bytes = ${fmtSize(report.totalBytes)}`);
  if (report.builtAt) console.log(`Built:   ${report.builtAt} (newest file in the build)`);
  if (report.source) {
    const s = report.source;
    console.log(`Source:  commit ${s.commit ?? 'unknown'}${s.uncommittedFiles ? `, ${s.uncommittedFiles} tracked file(s) with uncommitted changes` : ''}`);
  }

  console.log(`\nLargest ${report.largest.length} files`);
  for (const f of report.largest) {
    console.log(`  ${fmtMB(f.size).padStart(10)}  ${pct(f.size, FILE_HARD_LIMIT).padStart(6)} of 100 MB  ${f.rel}`);
  }

  console.log('\nBy file type');
  for (const row of report.byExt) {
    console.log(`  ${row.ext.padEnd(9)} ${fmtInt(row.files).padStart(5)} files  ${fmtMB(row.bytes).padStart(10)}  ${pct(row.bytes, report.totalBytes).padStart(6)}`);
  }

  console.log('\nChecks');
  for (const f of report.findings) {
    console.log(`  [${LEVEL_TAG[f.level]}] ${f.message}`);
    for (const detail of f.details) console.log(`           ${detail}`);
  }

  const fails = report.findings.filter((f) => f.level === 'fail').length;
  const warns = report.findings.filter((f) => f.level === 'warn').length;
  console.log(`\n${line}`);
  if (fails) console.log(`RESULT: NOT SAFE TO SHIP — ${fails} failed check(s), ${warns} warning(s).`);
  else {
    console.log(`RESULT: FITS GITHUB PAGES — every file is under 100 MB and the site stays under 1 GB${warns ? ` (${warns} warning(s) above)` : ''}.`);
    if (opts.check) console.log('Dry run only: nothing was copied. Run without --check to sync.');
  }
  console.log(line);
}

function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); }
  catch (error) { console.error(`${error.message}\n\n${HELP}`); return 2; }
  if (opts.help) { console.log(HELP); return 0; }

  const gate = readGateConfig();
  const report = audit(opts);
  const failed = report.findings.some((f) => f.level === 'fail');

  if (opts.json) {
    const { files, ...rest } = report;
    console.log(JSON.stringify({ ...rest, largest: (report.largest ?? []).map(({ rel, size }) => ({ rel, size })), gate, safeToShip: !failed }, null, 2));
  } else {
    printReport(report, opts);
  }

  if (failed) return 1;
  if (opts.check) return 0;
  if (opts.guard && !gate.found) {
    console.error(`Could not read unlockKey / path from ${LAUNCH_CONFIG}. Fix ARM_PLAY there, or pass --no-guard.`);
    return 1;
  }

  let outcome;
  try { outcome = sync(opts, report, gate); }
  catch (error) { console.error(`\nSYNC FAILED: ${error.message}`); return 1; }

  if (!opts.json) {
    console.log(`\nSynced ${fmtInt(report.fileCount)} files (${fmtMB(report.totalBytes)}) and verified every byte.`);
    console.log(`  -> ${opts.dest}`);
    if (opts.guard) console.log(`Canonical play-wrapper guard added to: ${outcome.guarded.join(', ') || '(already present)'} (key ${gate.unlockKey}, wrapper ${gate.gatePath})`);
  }
  return 0;
}

process.exitCode = main();
