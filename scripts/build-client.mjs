// Bundles the knowledge-base client as a DSH client.js module (factory + require).
// Invokes the native esbuild binary with inherited stdio (works under confined pipes).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outfile = path.join(root, 'client.js');
const bin = path.join(root, 'node_modules', '@esbuild', 'win32-x64', 'esbuild.exe');
if (!fs.existsSync(bin)) throw new Error('Missing esbuild native binary: ' + bin);

const banner = [
  'window.__ModuleLoader__.load({',
  "  id: 'dsh-juanyu-knowledge-base',",
  '  factory(require) {',
].join('\n');
const footer = [
  '    return __KB_PLUGIN__;',
  '  },',
  '});',
].join('\n');
const args = [
  path.join(root, 'src', 'entry.jsx'),
  '--bundle',
  '--format=iife',
  '--global-name=__KB_PLUGIN__',
  '--platform=browser',
  '--target=chrome120',
  '--external:react',
  '--jsx=transform',
  '--charset=utf8',
  '--log-level=warning',
  '--banner:js=' + banner,
  '--footer:js=' + footer,
  '--outfile=' + outfile,
];
const r = spawnSync(bin, args, { stdio: 'inherit', cwd: root });
if (r.error) throw r.error;
if (r.status !== 0) process.exit(r.status || 1);
const size = fs.statSync(outfile).size;
console.log('client.js written: ' + size + ' bytes');
