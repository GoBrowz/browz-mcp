# Set up Browz MCP: instructions for AI agents (Cline and others)

There is nothing to clone, build or write. The server is a ready npm package, `@browz/mcp`, which starts the MCP server
inside the Browz desktop app. You add one entry to the user's MCP settings. No API key, token or account is needed.

## 1. Check two things

- `node --version` prints 18 or later.
- The Browz app is installed. On a Mac it is `/Applications/Browz.app` (or `~/Applications/Browz.app`); on Windows
  `%LOCALAPPDATA%\Browz`; on Linux it is one AppImage file, wherever the user keeps it. If it is missing, ask the user to install it from https://gobrowz.com/download?ref=gh-browz-mcp
  and open it. You can still do step 2.

## 2. Add the server

**Cline command line**: run this once. `cline config mcp` then lists `browz`.

```sh
cline mcp add browz --yes -- npx -y @browz/mcp
```

**Cline extension in VS Code**: add this entry under `mcpServers` in `~/.cline/data/settings/cline_mcp_settings.json`. Create the
file if it does not exist, and keep any other servers in it.

```json
{
  "mcpServers": {
    "browz": {
      "command": "npx",
      "args": ["-y", "@browz/mcp"]
    }
  }
}
```

**Another client**: use its command in [README.md](README.md#install), or the same JSON entry in its MCP settings file.

## 3. Check it

The Browz app must be open. New tools may appear only in a new task or after a restart. Then call `browz_session_open` with
`task` set to `hello`: a browser opens and the reply holds a `sessionId`. Call `browz_session_close` with that `sessionId`.

If the tools are not there yet, this shows that the server starts and lists its tools:

```sh
npx -y @modelcontextprotocol/inspector --cli npx -y @browz/mcp --method tools/list
```

- "Browz is not open" (0.1.13 and earlier: "no Browz agent is reachable"): the Browz app is not open. Ask the user to open it, then try again.
- On Linux, "the Browz app was not found": Browz 0.1.13 or later must have been opened once, and on Ubuntu 23.10 or later the user
  must have clicked Allow in its window. See [README.md](README.md#install).
