// Finds the browz-mcp binary that ships inside the Browz desktop app.
// Order: BROWZ_MCP, then the app's install locations for this OS, then `browz-mcp` on PATH.
// An explicitly set BROWZ_MCP is the only candidate: if it is missing that is an error, never a
// silent fall-through to some other installed binary.
// A launcher is never taken for the server: npx puts this package's own bin shim on PATH (and pipx/uvx
// put the Python launcher's `browz-mcp` script there), and starting one of those would start this
// launcher again, endlessly. The server bundled with Browz is a native executable, so a PATH or
// install-location candidate that is a script (`#!`) is skipped; BROWZ_MCP is still taken as given.
// Pure apart from the injectable `exists` and `skip`, so the order is unit-tested on every OS.
import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import path from 'node:path';

export function candidates({ platform = process.platform, env = process.env } = {}) {
  if (env.BROWZ_MCP) return [env.BROWZ_MCP];
  const list = [];
  const home = env.HOME || env.USERPROFILE || '';
  if (platform === 'darwin') {
    list.push('/Applications/Browz.app/Contents/Resources/browz-mcp');
    if (home) list.push(path.posix.join(home, 'Applications/Browz.app/Contents/Resources/browz-mcp'));
  } else if (platform === 'win32') {
    const w = path.win32;
    if (env.LOCALAPPDATA) {
      list.push(w.join(env.LOCALAPPDATA, 'Browz', 'browz-mcp.exe'));
      list.push(w.join(env.LOCALAPPDATA, 'Programs', 'Browz', 'browz-mcp.exe'));
    }
    if (env.ProgramFiles) list.push(w.join(env.ProgramFiles, 'Browz', 'browz-mcp.exe'));
  } else {
    if (home) list.push(path.posix.join(home, '.local/lib/browz/browz-mcp'), path.posix.join(home, '.local/bin/browz-mcp'));
    list.push('/usr/lib/browz/browz-mcp', '/opt/browz/browz-mcp');
  }
  const exe = platform === 'win32' ? 'browz-mcp.exe' : 'browz-mcp';
  const sep = platform === 'win32' ? ';' : ':';
  const join = platform === 'win32' ? path.win32.join : path.posix.join;
  for (const dir of (env.PATH || env.Path || '').split(sep)) if (dir) list.push(join(dir, exe));
  return list;
}

export function locate(opts = {}, exists = existsSync, skip = () => false) {
  const list = candidates(opts);
  if ((opts.env || process.env).BROWZ_MCP) return list.find((p) => exists(p)) || null;
  return list.find((p) => exists(p) && !skip(p)) || null;
}

/** True when `file` starts with `#!`: a launcher script, never the bundled server. */
export function isScript(file) {
  let fd;
  try {
    fd = openSync(file, 'r');
    const head = Buffer.alloc(2);
    return readSync(fd, head, 0, 2, 0) === 2 && head[0] === 0x23 && head[1] === 0x21;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
