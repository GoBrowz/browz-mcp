#!/usr/bin/env node
// `npx @browz/mcp [--http [--port N]]` runs the Browz MCP server that ships with the Browz app.
// stdin/stdout/stderr are handed straight to the binary: MCP over stdio needs a clean stdout, so
// this launcher prints nothing on stdout and never reads or prints the Local API token.
// Without the app, plain stdio runs offline mode (lib/offline.mjs) instead of exiting.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { locate, candidates, isScript } from '../lib/locate.mjs';

// `setup` prints (or with --write applies) the configuration for an AI client; see lib/setup.mjs.
if (process.argv[2] === 'setup') {
  const { runSetup } = await import('../lib/setup.mjs');
  process.exit(runSetup(process.argv.slice(3)));
}

// How many launchers started each other to get here. A chain is fine (uvx browz-mcp may find a global
// npm install of this launcher, which finds the app), a loop is not: past MAX_HOPS we stop looking.
const MAX_HOPS = 3;
const hops = Number.parseInt(process.env.BROWZ_MCP_HOPS || '0', 10) || 0;
if (hops >= MAX_HOPS) {
  process.stderr.write(`browz-mcp: ${hops} launchers started each other; BROWZ_MCP or PATH points at a launcher, not at the server bundled with Browz.\n`);
}
const bin = hops >= MAX_HOPS ? null : locate({}, undefined, isScript);
if (!bin && process.env.BROWZ_MCP) {
  if (hops < MAX_HOPS) process.stderr.write(`browz-mcp: BROWZ_MCP is set to ${process.env.BROWZ_MCP}, which does not exist.\n`);
  process.exit(127);
}
if (!bin) {
  process.stderr.write(
    'browz-mcp: the Browz app was not found. Install Browz (https://gobrowz.com/download) and open it (no account needed for local use),\n' +
      'or set BROWZ_MCP to the browz-mcp binary. Looked in:\n' +
      candidates().slice(0, 8).map((p) => `  ${p}\n`).join(''),
  );
  // Plain stdio (what MCP clients and directory inspectors spawn): keep speaking MCP in offline mode,
  // listing the real tools and answering every call with how to install Browz (lib/offline.mjs).
  // Anything else (--http, serve, sign-in, …) needs the real server, so it still stops here.
  if (process.argv.length > 2) process.exit(127);
  process.stderr.write('browz-mcp: running in offline mode: the tools are listed, and each call explains how to install Browz.\n');
  const { runOffline } = await import('../lib/offline.mjs');
  runOffline({ version: launcherVersion() });
} else {
  const child = spawn(bin, process.argv.slice(2), { stdio: 'inherit', env: { ...process.env, BROWZ_MCP_HOPS: String(hops + 1) } });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => child.kill(sig));
  child.on('error', (e) => {
    process.stderr.write(`browz-mcp: could not start ${bin}: ${e.message}\n`);
    process.exit(126);
  });
  child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
}

/** This package's version: package.json from npm, or manifest.json in the Claude Desktop bundle. */
function launcherVersion() {
  for (const rel of ['../package.json', '../../manifest.json']) {
    try { return JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')).version; } catch { /* next */ }
  }
  return '0.0.0';
}
