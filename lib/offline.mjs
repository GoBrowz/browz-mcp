// Offline mode: what `npx -y @browz/mcp` does over stdio when the Browz app is not on this computer.
//
// Without it the launcher exited with 127 before the MCP handshake, so directory inspectors and
// crawlers, and anyone trying the package before installing Browz, saw a dead server. Now it still
// speaks MCP: initialize, ping and tools/list are answered as the bundled server answers them (same
// protocol versions, same 39 tools, from lib/tools.json, which is
// generated from the bundled server), and every tools/call returns an isError result that
// says how to install Browz.
//
// The dispatch mirrors the bundled server message for message (no batches, the same
// JSON-RPC error codes, notifications never answered), so a client sees the same protocol either way.
// It makes no network calls, reads no token, profile or data folder, and writes nothing but
// JSON-RPC on stdout; the Python launcher on PyPI (browz-mcp) does the same.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

export const DOWNLOAD_URL = 'https://gobrowz.com/download';
export const DOCS_URL = 'https://gobrowz.com/docs/ai-agents';
export const INSTALLER = 'curl -fsSL https://gobrowz.com/agents/install.sh | sh -s -- <client>';

export const INSTALL_MESSAGE =
  `We couldn't find the Browz app on this computer, so this tool can't run yet. ` +
  `Install Browz from ${DOWNLOAD_URL} and open it: no account is needed for local use, and your agent can work while the app shows its sign-in screen. ` +
  `Then restart your MCP client so it starts this server again, and keep Browz open while your agent works. ` +
  `On macOS and Linux, once Browz is installed, you can also add it to a client in one line: ${INSTALLER} ` +
  `(claude-code, claude-desktop, cursor or gemini-cli). ` +
  `If Browz is installed somewhere we don't look, set BROWZ_MCP to the path of its browz-mcp binary. ` +
  `Setup guide: ${DOCS_URL}`;

export const INSTRUCTIONS =
  'Browz gives each AI agent task its own isolated, fingerprint-protected browser profile, with its own ' +
  'proxy, cookies and storage. This server is running in offline mode because the Browz app is not ' +
  'installed here: the tools below are the real ones, and each call explains how to install Browz. ' +
  INSTALL_MESSAGE;

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The bundled tool list: { protocolVersions, tools }. */
export function loadBundle(url = new URL('./tools.json', import.meta.url)) {
  const doc = JSON.parse(readFileSync(url, 'utf8'));
  if (!Array.isArray(doc.tools) || !Array.isArray(doc.protocolVersions) || !doc.protocolVersions.length) {
    throw new Error('lib/tools.json is not a bundled tool list');
  }
  return { protocolVersions: doc.protocolVersions, tools: doc.tools };
}

/** One parsed JSON-RPC message -> the reply, or null when nothing must be sent. Pure. */
export function handleMessage(msg, { tools, protocolVersions, version }) {
  if (!isObject(msg)) return rpcError(null, INVALID_REQUEST, 'a message must be a JSON object');
  let id = null;
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
  if (hasId) {
    if (typeof msg.id !== 'string' && typeof msg.id !== 'number') return rpcError(null, INVALID_REQUEST, 'id must be a string or a number');
    id = msg.id;
  }
  if (typeof msg.method !== 'string') {
    // A response to something we sent (we send nothing): never answered.
    if (hasId && ('result' in msg || 'error' in msg)) return null;
    return rpcError(id, INVALID_REQUEST, 'method is required');
  }
  if (msg.jsonrpc !== '2.0') return hasId ? rpcError(id, INVALID_REQUEST, 'jsonrpc must be "2.0"') : null;
  if (!hasId) return null; // notifications are never answered
  const params = msg.params ?? null;
  if (params !== null && !isObject(params)) return rpcError(id, INVALID_PARAMS, 'params must be an object');
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  switch (msg.method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      return ok({
        protocolVersion: protocolVersions.includes(asked) ? asked : protocolVersions[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'browz', title: 'Browz', version },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools });
    case 'tools/call': {
      const name = params?.name;
      if (typeof name !== 'string') return rpcError(id, INVALID_PARAMS, 'params.name (the tool name) is required');
      if (!tools.some((t) => t.name === name)) return rpcError(id, INVALID_PARAMS, `unknown tool: ${name}`);
      return ok({ content: [{ type: 'text', text: INSTALL_MESSAGE }], isError: true });
    }
    default: return rpcError(id, METHOD_NOT_FOUND, `method not found: ${msg.method}`);
  }
}

/** One raw line -> the reply, or null. Batches are refused, as the bundled server refuses them. */
export function handleLine(raw, ctx) {
  let msg;
  try { msg = JSON.parse(raw); } catch { return rpcError(null, PARSE_ERROR, 'parse error'); }
  if (Array.isArray(msg)) return rpcError(null, INVALID_REQUEST, 'batch requests are not supported');
  return handleMessage(msg, ctx);
}

/** Serves MCP over stdio (newline-delimited JSON-RPC) until stdin closes. */
export function runOffline({ version, input = process.stdin, output = process.stdout } = {}) {
  const ctx = { ...loadBundle(), version };
  // A client that goes away mid-write is the end of the session, not a crash.
  output.on?.('error', () => process.exit(0));
  const rl = createInterface({ input, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    const reply = handleLine(line, ctx);
    if (reply) output.write(`${JSON.stringify(reply)}\n`);
  });
  // No process.exit here: on macOS stdout pipes are asynchronous, and exiting at once could drop the
  // last reply. With stdin closed nothing else keeps Node running, so it exits 0 once stdout drains.
  rl.on('close', () => { process.exitCode = 0; });
  return ctx;
}
