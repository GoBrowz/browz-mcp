// Ready-to-paste and one-click setup for every AI client Browz supports.
// One source for the desktop app's "Connect an AI agent" screen, the account page, the public
// docs page and the tests, so a snippet that works in one place works in all of them.
//
// Pure: no I/O, no globals, runs in Node and in the browser (btoa/TextEncoder fallbacks below).
// Tokens are never embedded. Remote snippets read the token from an environment variable
// (TOKEN_ENV) or let the client sign in with OAuth, so a copied snippet is safe to paste anywhere.
// Formats follow each client's public documentation.

export const SERVER_NAME = 'browz';
export const REMOTE_URL = 'https://mcp.gobrowz.com/mcp';
export const TOKEN_ENV = 'BROWZ_AGENT_TOKEN';
export const NPX = { command: 'npx', args: ['-y', '@browz/mcp'] };
export const MCPB_URL = 'https://gobrowz.com/agents/browz.mcpb';
// The same small task for every client, so each one is checked the same way.
export const SAMPLE_TASK =
  'Using Browz: create a new profile called agent-check, start it, open https://example.com, ' +
  'tell me the page title, take a screenshot, then stop the session and delete the profile.';
export const SAMPLE_EXPECT = 'Example Domain';

// The stdio server entry. Inside the app we know the bundled binary's path and data folder, so the
// config points straight at it (no npm needed); elsewhere `npx -y @browz/mcp` finds the app.
export function localServer({ mcpCommand, dataDir } = {}) {
  const s = mcpCommand ? { command: mcpCommand, args: [] } : { command: NPX.command, args: [...NPX.args] };
  if (dataDir) s.env = { BROWZ_DATA: dataDir };
  return s;
}

// Shell quoting for POSIX shells (a no-op for plain words, so common snippets stay readable).
export function shq(s) {
  s = String(s);
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

const json = (v) => JSON.stringify(v, null, 2);

function b64(str) {
  if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

// Cursor install link: `name` is a plain parameter, `config` is base64 of the bare server object.
export function cursorDeeplink(server, name = SERVER_NAME) {
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(b64(JSON.stringify(server)))}`;
}

// VS Code install link: a flat object of `name` plus the server fields, URL-encoded JSON.
export function vscodeInstallUrl(server, name = SERVER_NAME, scheme = 'vscode') {
  return `${scheme}:mcp/install?${encodeURIComponent(JSON.stringify({ name, ...server }))}`;
}

function cmdLine(server) {
  return [server.command, ...(server.args || [])].map(shq).join(' ');
}
function envFlags(server, flag) {
  return Object.entries(server.env || {}).map(([k, v]) => ` ${flag} ${shq(`${k}=${v}`)}`).join('');
}

const step = (title, lang, code, extra = {}) => ({ title, lang, code, ...extra });
const tokenStep = (tokenEnv) =>
  step('Put your Browz agent token in an environment variable (create one on this page)', 'sh', `export ${tokenEnv}=…   # paste the token you created; never commit it`);

// Every client's setup. `opts`: { mcpCommand, dataDir, remoteUrl, tokenEnv, mcpbUrl }.
// Each entry: { id, name, kind: 'app' | 'api' | 'framework', local, remote } where local/remote
// is null or { steps: [{title, lang, code, path?}], oneClick: [{label, href, kind}] }.
export function clientSetups(opts = {}) {
  const url = opts.remoteUrl || REMOTE_URL;
  const env = opts.tokenEnv || TOKEN_ENV;
  const local = localServer(opts);
  const name = SERVER_NAME;
  const bearerShell = `"Authorization: Bearer $${env}"`;
  const mcpServers = (entry) => json({ mcpServers: { [name]: entry } });

  return [
    {
      id: 'claude-code',
      name: 'Claude Code',
      kind: 'app',
      local: {
        steps: [step('Add Browz to Claude Code', 'sh', `claude mcp add --transport stdio${envFlags(local, '--env')} ${name} -- ${cmdLine(local)}`)],
        oneClick: [],
      },
      remote: {
        steps: [
          step('Add the remote server; Claude Code signs you in with your Browz account (run /mcp)', 'sh', `claude mcp add --transport http ${name} ${shq(url)}`),
          step('Or, without a browser sign-in, use an agent token', 'sh', `claude mcp add --transport http ${name} ${shq(url)} --header ${bearerShell}`),
        ],
        oneClick: [],
      },
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      kind: 'app',
      local: {
        steps: [
          step('Or add this to claude_desktop_config.json (Settings › Developer › Edit Config), then restart Claude', 'json', mcpServers(local), {
            path: {
              macos: '~/Library/Application Support/Claude/claude_desktop_config.json',
              windows: '%APPDATA%\\Claude\\claude_desktop_config.json',
              linux: '~/.config/Claude/claude_desktop_config.json',
            },
          }),
        ],
        oneClick: [{ label: 'Download browz.mcpb (double-click to install)', href: opts.mcpbUrl || MCPB_URL, kind: 'download' }],
      },
      remote: {
        steps: [
          step('Customize › Connectors › Add › Add custom connector, name it Browz, paste this URL and sign in with your Browz account', 'text', url),
        ],
        oneClick: [],
      },
    },
    {
      id: 'claude-ai',
      name: 'Claude.ai',
      kind: 'app',
      local: null,
      remote: {
        steps: [
          step('Customize › Connectors › Add › Add custom connector, name it Browz, paste this URL, choose "Sign in now" and sign in with your Browz account', 'text', url),
          step('In a chat, turn Browz on under + › Connectors, then ask', 'text', SAMPLE_TASK),
        ],
        oneClick: [],
      },
    },
    {
      id: 'openai',
      name: 'OpenAI (Responses API and Agents SDK)',
      kind: 'api',
      local: {
        steps: [
          step('Agents SDK (Python), running on the computer with Browz', 'python', [
            'import asyncio',
            'from agents import Agent, Runner',
            'from agents.mcp import MCPServerStdio',
            '',
            'async def main():',
            `    async with MCPServerStdio(name="${name}", params=${pyDict(local)}) as browz:`,
            '        agent = Agent(name="Browz agent", mcp_servers=[browz])',
            `        result = await Runner.run(agent, ${pyStr(SAMPLE_TASK)})`,
            '        print(result.final_output)',
            '',
            'asyncio.run(main())',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          tokenStep(env),
          step('Responses API (JavaScript): OpenAI calls the Browz remote server for you', 'js', [
            "import OpenAI from 'openai';",
            '',
            'const openai = new OpenAI();',
            'const response = await openai.responses.create({',
            "  model: 'gpt-5',",
            '  tools: [{',
            "    type: 'mcp',",
            `    server_label: '${name}',`,
            `    server_url: '${url}',`,
            `    authorization: process.env.${env},`,
            "    require_approval: 'never',",
            '  }],',
            `  input: ${jsStr(SAMPLE_TASK)},`,
            '});',
            'console.log(response.output_text);',
          ].join('\n')),
          step('Agents SDK (Python) with the hosted MCP tool', 'python', [
            'import os',
            'from agents import Agent, HostedMCPTool, Runner',
            '',
            'browz = HostedMCPTool(tool_config={',
            `    "type": "mcp", "server_label": "${name}", "server_url": "${url}",`,
            `    "authorization": os.environ["${env}"], "require_approval": "never",`,
            '})',
            'agent = Agent(name="Browz agent", tools=[browz])',
            `print(Runner.run_sync(agent, ${pyStr(SAMPLE_TASK)}).final_output)`,
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
    {
      id: 'grok',
      name: 'xAI Grok',
      kind: 'api',
      local: null,
      remote: {
        steps: [
          tokenStep(env),
          step('xAI SDK (Python): Grok calls the Browz remote server as a tool', 'python', [
            'import os',
            'from xai_sdk import Client',
            'from xai_sdk.chat import user',
            'from xai_sdk.tools import mcp',
            '',
            'client = Client(api_key=os.environ["XAI_API_KEY"])',
            'chat = client.chat.create(model="grok-4.7", tools=[',
            `    mcp(server_url="${url}", server_label="${name}", authorization=os.environ["${env}"]),`,
            '])',
            `chat.append(user(${pyStr(SAMPLE_TASK)}))`,
            'print(chat.sample().content)',
          ].join('\n')),
          step('Or the Responses API over HTTP', 'sh', [
            'curl https://api.x.ai/v1/responses \\',
            '  -H "Authorization: Bearer $XAI_API_KEY" -H "Content-Type: application/json" \\',
            `  -d "$(jq -n --arg t "$${env}" '{model: "grok-4.7", input: ${jsonInJq(SAMPLE_TASK)},`,
            `        tools: [{type: "mcp", server_label: "${name}", server_url: "${url}", authorization: $t}]}')"`,
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
    {
      id: 'gemini-cli',
      name: 'Gemini CLI',
      kind: 'app',
      local: {
        steps: [
          step('Add Browz for your user', 'sh', `gemini mcp add --scope user${envFlags(local, '-e')} ${name} ${cmdLine(local)}`),
          step('Or add it to ~/.gemini/settings.json', 'json', mcpServers(local), { path: { all: '~/.gemini/settings.json' } }),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          step('Add the remote server; run /mcp auth browz in Gemini CLI to sign in', 'sh', `gemini mcp add --scope user --transport http ${name} ${shq(url)}`),
          step('Or with an agent token', 'sh', `gemini mcp add --scope user --transport http --header ${bearerShell} ${name} ${shq(url)}`),
        ],
        oneClick: [],
      },
    },
    {
      id: 'cursor',
      name: 'Cursor',
      kind: 'app',
      local: {
        steps: [step('Or add it to ~/.cursor/mcp.json (all projects) or .cursor/mcp.json (one project)', 'json', mcpServers(local), { path: { all: '~/.cursor/mcp.json' } })],
        oneClick: [{ label: 'Add to Cursor', href: cursorDeeplink(local), kind: 'deeplink' }],
      },
      remote: {
        steps: [
          step('Or add it to ~/.cursor/mcp.json; Cursor signs you in with your Browz account', 'json', mcpServers({ url }), { path: { all: '~/.cursor/mcp.json' } }),
          step('Or with an agent token from the environment', 'json', mcpServers({ url, headers: { Authorization: `Bearer \${env:${env}}` } })),
        ],
        oneClick: [{ label: 'Add to Cursor', href: cursorDeeplink({ url }), kind: 'deeplink' }],
      },
    },
    {
      id: 'vscode',
      name: 'VS Code',
      kind: 'app',
      local: {
        steps: [
          step('Or from a terminal', 'sh', `code --add-mcp ${shq(JSON.stringify({ name, type: 'stdio', ...local }))}`),
          step('Or in .vscode/mcp.json (one workspace)', 'json', json({ servers: { [name]: { type: 'stdio', ...local } } }), { path: { all: '.vscode/mcp.json' } }),
        ],
        oneClick: [{ label: 'Add to VS Code', href: vscodeInstallUrl({ type: 'stdio', ...local }), kind: 'deeplink' }],
      },
      remote: {
        steps: [
          step('Or in .vscode/mcp.json; VS Code signs you in with your Browz account', 'json', json({ servers: { [name]: { type: 'http', url } } }), { path: { all: '.vscode/mcp.json' } }),
          step('Or with an agent token that VS Code asks for once and keeps in its secret storage', 'json', json({
            inputs: [{ type: 'promptString', id: 'browz-token', description: 'Browz agent token', password: true }],
            servers: { [name]: { type: 'http', url, headers: { Authorization: 'Bearer ${input:browz-token}' } } },
          })),
        ],
        oneClick: [{ label: 'Add to VS Code', href: vscodeInstallUrl({ type: 'http', url }), kind: 'deeplink' }],
      },
    },
    {
      id: 'browser-use',
      name: 'browser-use',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', 'pip install browser-use   # plus the Browz Python SDK: pip install browz-mcp'),
          step('Run an agent in a fresh Browz profile (it is deleted afterwards)', 'python', [
            'import asyncio',
            'from browser_use import Agent, ChatOpenAI',
            'from browz.agents import browz_session, browser_use_browser',
            '',
            'async def main():',
            '    with browz_session() as session:',
            '        agent = Agent(task="Open https://example.com and tell me the page title",',
            '                      llm=ChatOpenAI(model="gpt-5"), browser=browser_use_browser(session))',
            '        print((await agent.run()).final_result())',
            '',
            'asyncio.run(main())',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: null,
    },
    {
      id: 'stagehand',
      name: 'Stagehand',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', 'npm install @browserbasehq/stagehand@3 zod   # plus the Browz TypeScript SDK in sdk/typescript'),
          step('Drive a fresh Browz profile (it is deleted afterwards)', 'js', [
            "import { Stagehand } from '@browserbasehq/stagehand';",
            "import { withBrowzSession, stagehandOptions } from '@browz/sdk';",
            '',
            'await withBrowzSession(async (session) => {',
            "  const stagehand = new Stagehand(stagehandOptions(session, { model: 'anthropic/claude-haiku-5-5' }));",
            '  await stagehand.init();',
            '  const page = stagehand.context.pages()[0];',
            "  await page.goto('https://example.com');",
            '  console.log(await page.title());',
            '  await stagehand.close();',
            '});',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: null,
    },
    {
      id: 'langchain',
      name: 'LangChain',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', 'pip install langchain-mcp-adapters langgraph "langchain[openai]"'),
          step('Load the Browz tools into a LangChain agent', 'python', [
            'import asyncio',
            'from langchain_mcp_adapters.client import MultiServerMCPClient',
            'from langgraph.prebuilt import create_react_agent',
            '',
            'async def main():',
            `    client = MultiServerMCPClient({"${name}": {"transport": "stdio", ${pyDict(local).slice(1, -1)}}})`,
            '    agent = create_react_agent("openai:gpt-5", await client.get_tools())',
            `    out = await agent.ainvoke({"messages": [("user", ${pyStr(SAMPLE_TASK)})]})`,
            '    print(out["messages"][-1].content)',
            '',
            'asyncio.run(main())',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          tokenStep(env),
          step('Use the remote server from a hosted agent', 'python', [
            'import os',
            'from langchain_mcp_adapters.client import MultiServerMCPClient',
            '',
            `client = MultiServerMCPClient({"${name}": {"transport": "http", "url": "${url}",`,
            `    "headers": {"Authorization": "Bearer " + os.environ["${env}"]}}})`,
            'tools = await client.get_tools()  # inside an async function',
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
    {
      id: 'langgraph',
      name: 'LangGraph',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', 'pip install langgraph langchain-mcp-adapters langchain-anthropic   # plus the Browz Python SDK: pip install browz-mcp'),
          step('A LangGraph agent with the Browz tools (one MCP session for the whole run)', 'python', [
            'import asyncio',
            'from langchain_anthropic import ChatAnthropic',
            'from browz.agents import langchain_tool_session, langgraph_agent',
            '',
            'async def main():',
            '    async with langchain_tool_session() as tools:',
            '        agent = langgraph_agent(ChatAnthropic(model="claude-haiku-5-5"), tools)',
            `        out = await agent.ainvoke({"messages": [("user", ${pyStr(SAMPLE_TASK)})]})`,
            '        print(out["messages"][-1].content)',
            '',
            'asyncio.run(main())',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          tokenStep(env),
          step('The same agent through the remote server', 'python', [
            'from browz.agents import langchain_tool_session, langgraph_agent',
            '',
            'async with langchain_tool_session(remote=True) as tools:  # inside an async function',
            '    agent = langgraph_agent(model, tools)',
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
    {
      id: 'openai-agents',
      name: 'OpenAI Agents SDK',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', 'pip install openai-agents   # plus the Browz Python SDK: pip install browz-mcp'),
          step('An agent with the Browz MCP server', 'python', [
            'import asyncio',
            'from agents import Agent, Runner',
            'from browz.agents import AGENT_PROMPT, openai_agents_mcp_server',
            '',
            'async def main():',
            '    async with openai_agents_mcp_server() as browz:',
            '        agent = Agent(name="Browz agent", instructions=AGENT_PROMPT, mcp_servers=[browz])',
            `        result = await Runner.run(agent, ${pyStr(SAMPLE_TASK)}, max_turns=30)`,
            '        print(result.final_output)',
            '',
            'asyncio.run(main())',
          ].join('\n')),
          step('JavaScript (@openai/agents)', 'js', [
            "import { Agent, run } from '@openai/agents';",
            "import { openaiAgentsMcpServer, AGENT_PROMPT } from '@browz/sdk';",
            '',
            'const browz = await openaiAgentsMcpServer();',
            'await browz.connect();',
            'try {',
            "  const agent = new Agent({ name: 'Browz agent', instructions: AGENT_PROMPT, mcpServers: [browz] });",
            `  console.log((await run(agent, ${jsStr(SAMPLE_TASK)})).finalOutput);`,
            '} finally {',
            '  await browz.close();',
            '}',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          tokenStep(env),
          step('Your code connects to the remote server', 'python', [
            'from browz.agents import openai_agents_mcp_server',
            '',
            'async with openai_agents_mcp_server(remote=True) as browz:  # inside an async function',
            '    ...  # Agent(..., mcp_servers=[browz]) as above',
          ].join('\n')),
          step('Or OpenAI calls it for you (hosted MCP tool)', 'python', [
            'from agents import Agent',
            'from browz.agents import openai_hosted_mcp_tool',
            '',
            'agent = Agent(name="Browz agent", tools=[openai_hosted_mcp_tool()])',
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
    {
      id: 'crewai',
      name: 'CrewAI',
      kind: 'framework',
      local: {
        steps: [
          step('Install', 'sh', "pip install 'crewai[anthropic]' 'crewai-tools[mcp]'   # plus the Browz Python SDK: pip install browz-mcp"),
          step('A crew whose agent uses the Browz tools', 'python', [
            'from crewai import Agent, Crew, Task',
            'from browz.agents import AGENT_PROMPT, crewai_mcp_adapter',
            '',
            'with crewai_mcp_adapter() as tools:',
            '    agent = Agent(role="Browser operator", goal="Do web tasks in Browz browsers",',
            '                  backstory=AGENT_PROMPT, tools=tools, llm="anthropic/claude-haiku-5-5")',
            `    task = Task(description=${pyStr(SAMPLE_TASK)},`,
            '                expected_output="The page title", agent=agent)',
            '    print(Crew(agents=[agent], tasks=[task]).kickoff())',
          ].join('\n')),
        ],
        oneClick: [],
      },
      remote: {
        steps: [
          tokenStep(env),
          step('The same crew through the remote server', 'python', [
            'from browz.agents import crewai_mcp_adapter',
            '',
            'with crewai_mcp_adapter(remote=True) as tools:',
            '    ...  # Agent(..., tools=tools) as above',
          ].join('\n')),
        ],
        oneClick: [],
      },
    },
  ];
}

export function clientSetup(id, opts) {
  return clientSetups(opts).find((c) => c.id === id) || null;
}

// --- literal helpers: the generated code must be valid in its own language -------------------
function pyStr(s) {
  return JSON.stringify(s); // a JSON string is a valid Python string literal for this text
}
function jsStr(s) {
  return `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}
function pyDict(server) {
  const parts = [`"command": ${JSON.stringify(server.command)}`, `"args": ${JSON.stringify(server.args || [])}`];
  if (server.env) parts.push(`"env": ${JSON.stringify(server.env)}`);
  return `{${parts.join(', ')}}`;
}
function jsonInJq(s) {
  return JSON.stringify(s); // jq accepts JSON string literals
}
