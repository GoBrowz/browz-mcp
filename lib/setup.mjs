// `npx @browz/mcp setup [client] [--write] [--remote]`: prints a client's setup, or with
// --write adds Browz to that client's config file for you. The file is merged, never replaced:
// other servers and settings are kept, the old file is saved next to it as <file>.browz-backup,
// and an existing "browz" entry is only replaced when it differs.
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { clientSetups, localServer, REMOTE_URL, SERVER_NAME } from './clients.mjs';
import { locate } from './locate.mjs';

// Config files we can write, per client: where they live and the key servers go under.
export function configTarget(client, { platform = process.platform, env = process.env } = {}) {
  const home = env.HOME || env.USERPROFILE || '';
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const j = platform === 'win32' ? path.win32.join : path.posix.join;
  switch (client) {
    case 'claude-desktop':
      return {
        key: 'mcpServers',
        file: platform === 'darwin' ? j(home, 'Library/Application Support/Claude/claude_desktop_config.json')
          : platform === 'win32' ? j(appData, 'Claude', 'claude_desktop_config.json')
          : j(env.XDG_CONFIG_HOME || j(home, '.config'), 'Claude/claude_desktop_config.json'),
        remote: false,
      };
    case 'cursor': return { key: 'mcpServers', file: j(home, '.cursor', 'mcp.json'), remote: true };
    case 'gemini-cli': return { key: 'mcpServers', file: j(home, '.gemini', 'settings.json'), remote: true };
    default: return null;
  }
}

// The server entry --write puts in the file. Remote entries use sign-in (OAuth), never a token.
export function entryFor(client, { remote = false, remoteUrl = REMOTE_URL, ...opts } = {}) {
  if (!remote) return localServer(opts);
  if (client === 'gemini-cli') return { httpUrl: remoteUrl };
  return { url: remoteUrl };
}

// Pure merge: returns { text, changed }. Throws on a file that is not a JSON object, rather than
// guessing (the user's file is left alone).
export function mergeConfig(existingText, key, entry, name = SERVER_NAME) {
  let doc = {};
  if (existingText && existingText.trim()) {
    doc = JSON.parse(existingText);
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('the config file is not a JSON object');
  }
  const servers = doc[key] && typeof doc[key] === 'object' ? doc[key] : {};
  const changed = JSON.stringify(servers[name]) !== JSON.stringify(entry);
  return { text: JSON.stringify({ ...doc, [key]: { ...servers, [name]: entry } }, null, 2) + '\n', changed };
}

export function writeConfig(client, opts = {}, fs = { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync }) {
  const target = configTarget(client, opts);
  if (!target) throw new Error(`--write is not available for ${client}; copy the steps instead`);
  if (opts.remote && !target.remote) throw new Error(`${client} adds remote servers in its own settings (Connectors); see the steps`);
  const file = opts.file || target.file;
  const had = fs.existsSync(file);
  const { text, changed } = mergeConfig(had ? fs.readFileSync(file, 'utf8') : '', target.key, entryFor(client, opts));
  if (!changed) return { file, changed: false, backup: null };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const backup = had ? `${file}.browz-backup` : null;
  if (backup) fs.copyFileSync(file, backup);
  fs.writeFileSync(file, text);
  return { file, changed: true, backup };
}

export function renderSetup(client, opts = {}) {
  const all = clientSetups(opts);
  const list = client ? all.filter((c) => c.id === client) : all;
  if (!list.length) throw new Error(`unknown client ${client}; one of: ${all.map((c) => c.id).join(', ')}`);
  const out = [];
  for (const c of list) {
    for (const mode of ['local', 'remote']) {
      const m = c[mode];
      if (!m || (opts.remote ? mode !== 'remote' : false)) continue;
      out.push(`## ${c.name} (${mode === 'local' ? 'on this computer' : 'remote, https://mcp.gobrowz.com/mcp'})`);
      for (const l of m.oneClick) out.push(`${l.label}: ${l.href}`);
      for (const s of m.steps) out.push(`# ${s.title}${s.path ? ` (${Object.values(s.path).join(' | ')})` : ''}`, s.code, '');
    }
  }
  return out.join('\n');
}

export function runSetup(argv, { stdout = process.stdout, stderr = process.stderr, ...opts } = {}) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const flag = (f) => argv.includes(f);
  const client = args[0];
  try {
    if (flag('--help') || flag('-h')) {
      stdout.write('Usage: npx @browz/mcp setup [client] [--remote] [--write]\n' +
        `Clients: ${clientSetups().map((c) => c.id).join(', ')}\n` +
        '--write adds Browz to the config file of claude-desktop, cursor or gemini-cli (a backup is kept).\n');
      return 0;
    }
    if (flag('--write')) {
      if (!client) throw new Error('say which client to write, e.g. setup claude-desktop --write');
      // A local entry points straight at the server bundled with Browz when it is installed here
      // so the client does not need npm at run time; otherwise `npx -y @browz/mcp`.
      const remote = flag('--remote');
      const found = remote || opts.mcpCommand ? null : locate({ platform: opts.platform, env: opts.env });
      const r = writeConfig(client, { ...opts, remote, ...(found ? { mcpCommand: found } : {}) });
      stdout.write(r.changed ? `Added Browz to ${r.file}${r.backup ? ` (previous file kept as ${r.backup})` : ''}. Restart ${client} to load it.\n`
        : `${r.file} already has this Browz entry; nothing changed.\n`);
      return 0;
    }
    stdout.write(renderSetup(client, { ...opts, remote: flag('--remote') }) + '\n');
    return 0;
  } catch (e) {
    stderr.write(`browz-mcp setup: ${e.message}\n`);
    return 1;
  }
}
