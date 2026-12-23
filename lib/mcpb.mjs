// Builds browz.mcpb, the one-click Claude Desktop extension.
// An MCP Bundle is a zip with manifest.json at the top (public spec: github.com/modelcontextprotocol/mcpb,
// MANIFEST.md, manifest_version 0.3). Ours is a "node" bundle holding only this package's launcher,
// which has no dependencies: Claude Desktop runs it with its own Node, and it starts the browz-mcp
// binary that ships inside the Browz app, exactly like `npx -y @browz/mcp` does.
// The zip is written by hand (stored + deflated entries, fixed timestamps), so the same sources
// always give byte-identical output and the build needs nothing outside Node.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// lib/offline.mjs and its tool list: without the Browz app the extension still lists its tools and
// answers each call with how to install Browz, instead of failing to start.
export const FILES = ['bin/browz-mcp.mjs', 'lib/locate.mjs', 'lib/offline.mjs', 'lib/tools.json'];

export function manifest(version = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version) {
  return {
    manifest_version: '0.3',
    name: 'browz',
    display_name: 'Browz',
    version,
    description: 'Drive your Browz browser profiles: create and start profiles, browse, fill in forms and take screenshots.',
    long_description:
      'Connects Claude to the Browz app on this computer. Browz must be installed and open; without it ' +
      'the extension lists its tools and each one explains how to install Browz. ' +
      'The extension starts the browz-mcp server that ships with the app; it reads the app\'s own ' +
      'credentials, so there is nothing to paste.',
    author: { name: 'Browz', url: 'https://gobrowz.com' },
    homepage: 'https://gobrowz.com/docs/ai-agents',
    documentation: 'https://gobrowz.com/docs/ai-agents',
    server: {
      type: 'node',
      entry_point: 'server/bin/browz-mcp.mjs',
      mcp_config: { command: 'node', args: ['${__dirname}/server/bin/browz-mcp.mjs'], env: {} },
    },
    tools_generated: true,
    compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=18.0.0' } },
    keywords: ['browser', 'automation', 'browz', 'profiles'],
    license: 'MIT',
  };
}

// Minimal zip (PKWARE APPNOTE): local headers, data, central directory, end record.
export function zip(entries) {
  const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1; // 2026-01-01 00:00, fixed
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const deflated = deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const body = useDeflate ? deflated : raw;
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(raw) >>> 0;
    const head = (sig, central) => {
      const b = Buffer.alloc(central ? 46 : 30);
      let o = 0;
      b.writeUInt32LE(sig, o); o += 4;
      if (central) { b.writeUInt16LE(20, o); o += 2; } // version made by
      b.writeUInt16LE(20, o); o += 2; // version needed
      b.writeUInt16LE(0x0800, o); o += 2; // UTF-8 names
      b.writeUInt16LE(useDeflate ? 8 : 0, o); o += 2;
      b.writeUInt16LE(DOS_TIME, o); o += 2;
      b.writeUInt16LE(DOS_DATE, o); o += 2;
      b.writeUInt32LE(crc, o); o += 4;
      b.writeUInt32LE(body.length, o); o += 4;
      b.writeUInt32LE(raw.length, o); o += 4;
      b.writeUInt16LE(nameBuf.length, o); o += 2;
      b.writeUInt16LE(0, o); o += 2; // extra
      if (central) {
        b.writeUInt16LE(0, o); o += 2; // comment
        b.writeUInt16LE(0, o); o += 2; // disk
        b.writeUInt16LE(0, o); o += 2; // internal attrs
        b.writeUInt32LE(((name.endsWith('.mjs') ? 0o100755 : 0o100644) << 16) >>> 0, o); o += 4;
        b.writeUInt32LE(offset, o); o += 4;
      }
      return Buffer.concat([b, nameBuf]);
    };
    const local = Buffer.concat([head(0x04034b50, false), body]);
    centrals.push(head(0x02014b50, true));
    locals.push(local);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

export function buildMcpb() {
  return zip([
    { name: 'manifest.json', data: JSON.stringify(manifest(), null, 2) + '\n' },
    ...FILES.map((f) => ({ name: `server/${f}`, data: readFileSync(path.join(root, f)) })),
  ]);
}
