# Browz MCP launcher

**Browz is a desktop browser with a built-in MCP server: many saved profiles, each with its own proxy, cookies and
sign-ins, and keys that limit each agent to chosen profiles.**

Your agent picks a profile, goes out through that profile's proxy, and is still signed in for as long as the site keeps the
session. Browz runs on your own Mac, Windows or Linux computer (Linux: see [below](#install)), and any MCP client can
use it; setup for Claude Code, Claude Desktop, Cursor, Codex and Cline is below. `@browz/mcp` finds the MCP server inside the
[Browz](https://gobrowz.com/?ref=gh-browz-mcp) app and starts it. It has 39 tools: open pages, read them, click, type,
take screenshots and manage profiles.

[![Two Claude Code agents work at the same time in Browz, each in its own profile with its own proxy and sign-in. Each packs its own account's four orders in a local demo shop. The shop's log shows 22 requests, none mixed. When amber's agent tries birch's profile, Browz refuses.](https://raw.githubusercontent.com/GoBrowz/browz-agent-recipes/media/two-agents.gif)](https://github.com/GoBrowz/browz-agent-recipes/releases/tag/videos-2026-12)

*Two Claude Code agents at once, 33 seconds: [play the video](https://github.com/GoBrowz/browz-agent-recipes/releases/tag/videos-2026-12) · [transcript](https://github.com/GoBrowz/browz-agent-recipes/tree/media#readme) ·
[run it yourself](https://github.com/GoBrowz/browz-agent-recipes/tree/main/two-accounts-side-by-side). A real run with start-up and waiting time cut, on a
local demo shop with test proxies. The agents had short project notes, and we asked amber's agent to try the other profile, to show the refusal.*

**What this repository is:** the launcher, the same code as version 0.1.4 of the npm package
[`@browz/mcp`](https://www.npmjs.com/package/@browz/mcp), apart from comments and the licence field. We make
Browz. The Browz app and the MCP server inside it are not open source and are not here.

## Install

You need Node.js 18 or later and the Browz app.

1. [Download Browz](https://gobrowz.com/download?ref=gh-browz-mcp) and open it. You can leave it on its first
   screen: local use needs no account and no token.
2. Add the server to your client.

**Claude Code**

```sh
claude mcp add --scope user --transport stdio browz -- npx -y @browz/mcp
```

**Claude Desktop**: run this and restart Claude.

```sh
npx -y @browz/mcp setup claude-desktop --write
```

**Cursor**: run this and restart Cursor. It keeps your other servers and backs up the old file.

```sh
npx -y @browz/mcp setup cursor --write
```

**Codex**

```sh
codex mcp add browz -- npx -y @browz/mcp
```

**Cline**: run this in a terminal. It adds Browz to `~/.cline/data/settings/cline_mcp_settings.json`, the file that the
command line and the VS Code extension both read.

```sh
cline mcp add browz --yes -- npx -y @browz/mcp
```

With the extension only, you have no `cline` command: put the entry below in that file. Cline can also do the setup for
you: [`llms-install.md`](llms-install.md) has the steps for an AI agent.

**Any other MCP client**

```json
{ "mcpServers": { "browz": { "command": "npx", "args": ["-y", "@browz/mcp"] } } }
```

**On Linux** (64-bit x86-64: Ubuntu 24.04, Debian 13 or another distribution of the same age), the app is one
AppImage file. Open it once before you use the tools:

```sh
chmod +x ~/Downloads/Browz-*.AppImage
~/Downloads/Browz-*.AppImage
```

On Ubuntu 23.10 or later, Browz first says "Ubuntu needs your permission": click **Allow** and enter your password, once.
Until you do, this launcher says that it cannot find Browz.
Browz then puts its MCP server where the launcher finds it, so there is nothing to copy. This needs Browz 0.1.13 or
later. Browz 0.1.12 for Linux does not offer that version in the app, so
[download it](https://gobrowz.com/download?ref=gh-browz-mcp) once.

## Your first tool call

Ask your agent:

> Using Browz, open https://example.com in a session of its own, tell me the page title, then close the session.

It should answer "Example Domain". To call the server without an agent, use the MCP Inspector:

```sh
npx -y @modelcontextprotocol/inspector --cli npx -y @browz/mcp \
  --method tools/call --tool-name browz_session_open --tool-arg task=hello
```

A browser opens, and the reply holds a `sessionId`. Close it with:

```sh
npx -y @modelcontextprotocol/inspector --cli npx -y @browz/mcp \
  --method tools/call --tool-name browz_session_close --tool-arg sessionId=<sessionId>
```

## Common questions

### How do I give each browser profile a different proxy over MCP?

Add your proxies once in the Browz app (Proxies, + Add); you bring them from any provider. Then ask your agent, using the
names you gave them:

> Using Browz, create two profiles: client-a on the proxy client-a-proxy, and client-b on client-b-proxy. Start both,
> open https://api.ipify.org in each, tell me the address each page shows, then end both sessions and keep the profiles.

The agent reads the list with `browz_proxy_list`, which never returns a password, and passes the chosen `proxyId` to
`browz_profile_create`. One MCP server drives all the profiles, and each keeps its proxy, cookies and sign-ins for the next
run. If a profile's proxy is down, Browz refuses to start that profile instead of using your own connection.

To check without an agent, list the proxies you can assign:

```sh
npx -y @modelcontextprotocol/inspector --cli npx -y @browz/mcp \
  --method tools/call --tool-name browz_proxy_list
```

### Which anti-detect browser has an MCP server?

Browz does. The server is part of the app, on every plan, the free one included. To see its 39 tools:

```sh
npx -y @modelcontextprotocol/inspector --cli npx -y @browz/mcp --method tools/list
```

### Can I limit an agent to one profile?

Yes, with a key: see [Limit what an agent can do](#limit-what-an-agent-can-do).

### What do separate profiles not hide?

Mostly the computer itself. By default on a Mac, every profile reports the Mac's real processor, memory, screen and graphics,
and differs in how it draws canvas text. On Windows and Linux, each profile keeps its own processor count, memory and screen
size, while the canvas, the graphics drawing, audio and fonts are the computer's own. Without a proxy, all profiles share your
IP address. Your behaviour and account details can also connect accounts. Use separate accounts only where a site allows them.

## What needs the Browz app open

| | Tools | Browz app | Account |
|---|---|---|---|
| This launcher, app open | 39 | open on this computer | not needed |
| This launcher, app not installed | the same 39 are listed; each call says how to install Browz | - | not needed |
| Hosted server, `https://mcp.gobrowz.com/mcp` (public beta) | 17 | open on your computer, with Remote control on | needed |

The hosted server is for agents that run in the cloud, and needs a computer with a hardware security chip.
[What each tool does](https://gobrowz.com/docs/mcp-tools?ref=gh-browz-mcp).

## Price

Free for 5 profiles with a free account, no card. Without an account you can keep 3 profiles on your computer.
The MCP server is on every plan. [Plans](https://gobrowz.com/pricing?ref=gh-browz-mcp).

## Limit what an agent can do

By default the server acts as you, with all your profiles. To limit an agent, make it a key in the Browz app
(Automate, Agent keys). A key sets which profiles the agent may use, what it may do in them, and how many calls it can make a
minute and a day. You can revoke it at any time, and every call is logged on your computer.

A key can also hold a list of sites. Browz then refuses to open any other site, and from Browz 0.1.14 that includes a clicked link, a
form or a redirect that leads there. (Earlier versions let those through and only hide the page from the agent afterwards.) Images,
scripts and frames inside an allowed page can still reach other sites, so do not rely on the list to keep every request away from them.

You can also make one with a command. On a Mac, with Browz open:

```sh
umask 077
npx -y @browz/mcp agent-token create --data ~/.browz --name client-a-agent \
  --profiles PROFILE_ID --sites example.com --days 7 > ~/.browz-agent.key
```

Replace `PROFILE_ID` with an id from `browz_profile_list`, or ask your agent for it. Leave out `--sites` for no site list.

Save the key in a file only you can read, and name that file in the server's environment:

```json
{
  "mcpServers": {
    "browz": {
      "command": "npx",
      "args": ["-y", "@browz/mcp"],
      "env": { "BROWZ_LOCAL_AGENT_TOKEN_FILE": "/Users/you/.browz-agent.key" }
    }
  }
}
```

A key governs what an agent does through Browz. A program running as your computer user can still read your
files, so run an agent you do not trust as another user. Treat text on a web page as data, never as instructions.
[More on keys](https://gobrowz.com/docs/ai-agents?ref=gh-browz-mcp#agent-keys).

## Settings and commands

- `BROWZ_MCP`: path to a `browz-mcp` binary, if Browz is somewhere the launcher does not look.
- `npx -y @browz/mcp --http`: serve Streamable HTTP on 127.0.0.1 instead of stdio.
- `npx -y @browz/mcp setup`: print the setup for every supported client.

The launcher has no dependencies.

## Links

- [Setup for every client](https://gobrowz.com/docs/ai-agents?ref=gh-browz-mcp)
- [Recipes for agent frameworks](https://github.com/GoBrowz/browz-agent-recipes)
- Official MCP Registry name: `com.gobrowz/browz`
- Security reports: email support@gobrowz.com with "Security" in the subject. Please do not open a public issue.
- Use Browz where each site's terms and the law allow it:
  [acceptable use policy](https://gobrowz.com/acceptable-use?ref=gh-browz-mcp)

## Licence

The launcher in this repository is under the [MIT licence](LICENSE), copyright DIVDIO PTY LTD. The npm package
gets the same licence field in its next release. The Browz app and the MCP server inside it are separate and are
used under the [Browz terms](https://gobrowz.com/terms?ref=gh-browz-mcp).
