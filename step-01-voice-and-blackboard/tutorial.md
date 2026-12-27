# Tutorial: code step 01 by hand

You will type a blackboard that opens inside Claude and stays in step with Claude's voice. You start with an empty folder and end with the same code as [this folder](README.md).

There are two ways to build this step:

- **This tutorial**, when you want to understand every line. You type the code yourself, in small pieces.
- **The [prompts in the README](README.md#build-it-yourself)**, when you want to practise building with Claude Code. You describe what you want, and Claude writes the code.

You need basic TypeScript. You don't need to know MCP, Cloudflare Workers or Durable Objects. Each new word is explained where it first appears.

## What you will build

Three programs talk to each other:

```text
 You  <-- voice -->  Claude  -- start_lesson, show_board, draw_step -->  Your server
                       |                                                    ^
                       | opens the board                                    |
                       v                                                    |
                   The board  ------- board_poll, board_event --------------+
                                  (through Claude, not directly)
```

- **Claude** is the teacher. It speaks, and it decides what to draw.
- **Your server** keeps the lesson and the drawings.
- **The board** is a web page that Claude shows in the conversation. Every second it asks your server: "Is there something new?"

The work has ten parts:

| Part | What works at the end |
| --- | --- |
| 1 | A small server that answers only at a secret address |
| 2 | An MCP server with one tool, and a board to open |
| 3 | A memory for the lesson, and a board that asks for news |
| 4 | Drawings: text, lists, boxes, tables, and dots to count |
| 5 | A tool that draws, and knows whether the learner can see it |
| 6 | The lesson, the prepared boards, and the rules for the teacher |
| 7 | Questions, and answers that the learner can tap |
| 8 | A log of each lesson, and your server on the internet |
| 9 | A comparison with our code, and tests that you break on purpose |
| 10 | A real lesson by voice |

## How to follow this tutorial

Above each piece of code, one sentence tells you what to do with it:

- **Create** a file: the block is the whole file.
- **Find** some lines, and then **add** the next block below or above them, or **replace** them with it.
- **Delete** the lines in the block.
- **Add this to the end**: put the block after the last line of the file.

Empty lines at the start or end of a block are there on purpose. They only keep the functions apart, so nothing breaks if you miss one.

At the end of each part you run something. Don't go on until it works. If you get stuck, compare your file with the same file in our folder.

The commands are for macOS and Linux. On Windows, run them in WSL or Git Bash.

## Part 1: A server that answers

**A Worker** is a small program that runs on Cloudflare's computers. It gets a request and returns an answer, like any web server, but you don't rent or manage a machine. You can run the same Worker on your own computer while you build it.

Make your folder beside our step folders. This matters, because one script looks for a file in the folder above. Git ignores folders whose names start with `my-`, so your work stays yours. Open a terminal in the folder that holds `step-01-voice-and-blackboard`. Run this:

```sh
mkdir my-step-01
cd my-step-01
```

`package.json` names the project, its commands and the packages it needs. Create `package.json`:

```json
{
  "name": "my-step-01",
  "version": "0.5.3",
  "private": true,
  "type": "module",
  "description": "Step 01: Claude teaches aloud and draws on a blackboard",
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "dev": "node scripts/key.mjs && cf dev",
    "deploy": "node scripts/key.mjs && node scripts/deploy.mjs",
    "address": "node scripts/address.mjs",
    "report": "node scripts/report.mjs",
    "typecheck": "cf workers types && tsc",
    "test": "npm run typecheck && vitest run"
  },
  "devDependencies": {
    "@cloudflare/vite-plugin": "^2.2.3",
    "@cloudflare/vitest-plugin": "^1.13.2",
    "@modelcontextprotocol/client": "^2.6.0",
    "@types/node": "^24.19.5",
    "cf": "1.4",
    "typescript": "^7.1.2",
    "vite": "^8.4.6",
    "vitest": "^5.1.2"
  },
  "dependencies": {
    "@modelcontextprotocol/ext-apps": "^2.2.0",
    "@modelcontextprotocol/server": "^2.6.0",
    "agents": "^0.38.1",
    "zod": "^4.6.7"
  }
}
```

Four packages run in the finished server:

- `@modelcontextprotocol/server` speaks MCP, the language between Claude and your server. Part 2 explains it.
- `@modelcontextprotocol/ext-apps` lets a tool open a page.
- `agents` is from Cloudflare. It connects an MCP server to a Worker.
- `zod` checks that the input of a tool has the right shape.

The others are only for building and testing. `cf` is Cloudflare's command-line tool. `vite` builds the project, and `vitest` runs the tests.

Packages change over time. Copy our `package-lock.json`, so that you get exactly the versions that we tested. Run this:

```sh
cp ../step-01-voice-and-blackboard/package-lock.json .
npm install
```

Next come the settings. You can copy these files instead of typing them, but read them first.

`tsconfig.json` holds the rules for TypeScript. `noEmit` means that TypeScript only checks the code. Vite does the building. The last line includes `.cloudflare/types`, a folder that `cf` fills with types made from your own configuration. Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "es2024",
    "lib": ["es2024"],
    "module": "preserve",
    "moduleResolution": "bundler",
    "types": ["node", "vite/client", "@cloudflare/vitest-plugin/types"],
    "strict": true,
    "noEmit": true,
    "resolveJsonModule": true,
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src", "test", "cloudflare.config.ts", ".cloudflare/types"]
}
```

Vite needs one plugin, so that it can run your code as a Worker. Create `vite.config.ts`:

```ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [cloudflare()] });
```

Now tell Cloudflare about your Worker: its name, the date whose behaviour you want, and where the code starts. `env` lists the values that the Worker receives from outside. Ours is a secret, so its value is never written in this file. Create `cloudflare.config.ts`:

```ts
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "voice-board", // the same in every step, so your address stays the same
    compatibilityDate: "2026-12-17",
    entrypoint,
    workersDev: true,
    previewUrls: false,
    env: { CONNECTOR_KEY: bindings.secret() },
  },
});
```

**Why a key?** Your server will be on the internet, and this step has no sign-in. So the address ends in a long random key, and only somebody who knows the whole address can use the server. This script makes the key once and keeps it in `.dev.vars` in the folder above, where all steps can share it. Then it copies the file into your folder, where `cf` looks for it. Git ignores both files. Create `scripts/key.mjs`:

```js
// Makes the random key in your address, the first time.
// It sits beside the step folders, so every step uses the same address. `cf dev` needs a copy in here.

import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";

const shared = new URL("../../.dev.vars", import.meta.url);
if (!existsSync(shared)) writeFileSync(shared, `CONNECTOR_KEY=${randomBytes(18).toString("base64url")}\n`, { mode: 0o600 });
copyFileSync(shared, new URL("../.dev.vars", import.meta.url));
```

Now the Worker itself. `fetch` runs for every request. It answers at the secret address, and says "Not found" everywhere else. Create `src/index.ts`:

```ts
// The front door. It checks the key in the address.

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    // There is no sign-in yet, so the key in the address is the only lock.
    if (env.CONNECTOR_KEY && pathname === `/mcp/${env.CONNECTOR_KEY}`) return new Response("The door is open.");
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
```

`env.CONNECTOR_KEY &&` looks unnecessary, but it protects you. If the key is missing one day, the door stays closed.

You never wrote the type `Env`. `cf workers types` makes it from `cloudflare.config.ts`, and `npm run typecheck` runs that command first.

### Run it

Check the types. Run this:

```sh
npm run typecheck
```

It should end without an error. Now start the Worker on your computer. Run this:

```sh
npm run dev
```

It prints a local address, such as `http://localhost:5173`. Leave it running and open a second terminal in `my-step-01`. If your address has another number, use that one. Run this:

```sh
curl http://localhost:5173/mcp/$(cut -d= -f2 .dev.vars)
curl http://localhost:5173/mcp/wrong
```

The first line reads the key from `.dev.vars` and puts it in the address. You should see:

```text
The door is open.
Not found
```

Stop the Worker with Ctrl+C.

## Part 2: A tool that opens a board

**MCP**, the Model Context Protocol, is a standard way for an AI app to use other programs. Your program is an **MCP server**. It offers **tools**: functions with a name, a description and an input. Claude reads the descriptions and decides when to call a tool. In Claude, a server that you add is called a **connector**.

**An MCP App** adds a screen to a tool. The server also offers a web page, called a **resource**. The tool says, "When you call me, show this page." Claude then opens the page inside the conversation.

### The page

The page runs in a **sandbox**: a closed frame that can't load anything from other websites. So everything has to be inside this one file.

First come the styles. There is nothing about MCP in them, so you can copy the part between `<style>` and `</style>` from our `src/board.html`. The body has a status line, a title, a place for the drawing, a place for a question, and two buttons.

At the end is a small script:

- `App` comes from the ext-apps package. It is the board's connection to Claude. You will put it at the line `/*__EXT_APPS__*/` in a moment.
- `ontoolresult` runs when Claude sends the board the answer of the tool that opened it. The first line of that answer holds the lesson's id, and the board remembers it.
- `fitHost` leaves room at the edges when the app that shows the board asks for it.

Create `src/board.html`:

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blackboard</title>
<style>
  :root { --board: #23392f; --line: #3d5648; --chalk: #f3f1e7; --dim: #b4c2b8; --mark: #ffd84d; --bad: #ffb3a1; color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--board); color: var(--chalk); font: 18px/1.45 ui-rounded, "Avenir Next", "Segoe UI", system-ui, sans-serif; }
  #app { min-height: 440px; display: flex; flex-direction: column; padding: 16px; }
  header, footer { display: flex; align-items: center; gap: 8px; color: var(--dim); font-size: 14px; }
  header { justify-content: space-between; }
  h1 { margin: 12px 0 0; font-size: 27px; line-height: 1.2; font-weight: 600; text-wrap: balance; }
  main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 22px; padding: 22px 0; }
  p, ul, pre { margin: 0; }
  ul { padding-left: 1.2em; display: grid; gap: 8px; }
  pre { font: 15px/1.5 ui-monospace, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; border-left: 3px solid var(--line); padding-left: 14px; }
  table { border-collapse: collapse; width: 100%; font-size: 16px; }
  th, td { text-align: left; padding: 8px 10px 8px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { color: var(--dim); font-weight: 600; }
  .boxes { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .box { border: 2px solid var(--chalk); border-radius: 10px; padding: 12px 16px; text-align: center; }
  .arrow { color: var(--dim); font-size: 24px; }
  .back { flex-basis: 100%; color: var(--dim); font-size: 16px; }
  .dots { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
  .group { display: grid; gap: 8px; border: 2px solid var(--line); border-radius: 12px; padding: 12px; }
  .dot { width: 24px; height: 24px; border-radius: 50%; background: var(--chalk); }
  .dot.crossed { background: none; border: 2px dashed var(--dim); color: var(--mark); font: 700 22px/20px system-ui, sans-serif; text-align: center; }
  .sum { flex-basis: 100%; font-size: 34px; font-weight: 600; }
  .lit { color: var(--mark); border-color: var(--mark); font-weight: 600; }
  .new { animation: chalk .45s ease-out both; }
  @keyframes chalk { from { opacity: 0; transform: translateY(6px); } }
  @media (prefers-reduced-motion: reduce) { .new { animation: none; } }
  #question { border-top: 1px solid var(--line); padding: 14px 0; display: grid; gap: 10px; }
  #options { display: flex; flex-wrap: wrap; gap: 8px; }
  button { font: inherit; font-size: 16px; color: var(--chalk); background: transparent; border: 1px solid var(--dim); border-radius: 8px; padding: 9px 14px; min-height: 44px; cursor: pointer; }
  button:hover:not(:disabled) { border-color: var(--chalk); }
  button:focus-visible { outline: 3px solid var(--mark); outline-offset: 2px; }
  button:disabled { opacity: .4; cursor: default; }
  button.picked { border-color: var(--mark); color: var(--mark); opacity: 1; }
  footer { flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 12px; }
  footer button { font-size: 14px; }
  .bad { color: var(--bad); }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div id="app">
  <header><span id="status" role="status">Connecting to the lesson</span><span id="count"></span></header>
  <h1 id="title">Blackboard</h1>
  <main id="drawing" aria-live="polite"><p>The first board is on its way.</p></main>
  <section id="question" hidden><strong id="question-text"></strong><div id="options"></div><span id="answer-note"></span></section>
  <footer>
    <button id="previous" disabled>Previous</button>
    <button id="next" disabled>Next</button>
  </footer>
</div>
<script type="module">
/*__EXT_APPS__*/
const { App } = globalThis.ExtApps;
const $ = (id) => document.getElementById(id);

const app = new App({ name: "Blackboard", version: "0.1.0" }, { availableDisplayModes: ["inline", "fullscreen"] });
let lessonId = null;

function status(message, bad = false) {
  if ($("status").textContent !== message) $("status").textContent = message;
  $("status").classList.toggle("bad", bad);
}

app.ontoolresult = ({ content }) => {
  const id = content?.find((c) => c.type === "text")?.text.match(/^lesson_id: (\w+)/)?.[1];
  if (!id) return status("The lesson did not start. Ask Claude to try again.", true);
  if (lessonId) return;
  lessonId = id;
  status("Connected");
};

function fitHost(context) {
  const inset = context?.safeAreaInsets;
  if (inset) $("app").style.padding = `${16 + inset.top}px ${16 + inset.right}px ${16 + inset.bottom}px ${16 + inset.left}px`;
}
app.onhostcontextchanged = fitHost;

await app.connect();
fitHost(app.getHostContext());
</script>
</body>
</html>
```

`textContent` puts a message on the page as plain text. We never use `innerHTML` for words that come from outside, so they can't add code to the page.

### Put the client inside the page

The ext-apps package has a file with its whole client in it, `app-with-deps`. With `?raw`, Vite gives you that file as text. It ends with a line such as `export { a as App }`. A script inside a page has no use for an export, so this code turns the line into a global object, `globalThis.ExtApps`. Then it puts the text at the marked line. Create `src/board.ts`:

```ts
// Puts the MCP Apps client inside board.html.
// The board runs in a sandbox that blocks other websites, so it can't load the client from anywhere.

import client from "@modelcontextprotocol/ext-apps/app-with-deps?raw";
import page from "./board.html?raw";

// The client is a module that ends in "export { a as App, ... }". Inside a page we need plain names instead.
const inlined = client.replace(/export\s*\{([^}]+)\};?\s*$/, (_, names: string) => {
  const pairs = names.split(",").map((pair) => {
    const [local, exported] = pair.split(" as ").map((name) => name.trim());
    return `${exported ?? local}:${local}`;
  });
  return `globalThis.ExtApps={${pairs.join(",")}};`;
});

export const boardHtml = page.replace("/*__EXT_APPS__*/", () => inlined);
```

Why is the last argument of `replace` a function, `() => inlined`? In a plain replacement text, JavaScript gives signs like `$&` a special meaning, and the client's code may contain them. The result of a function is used exactly as it is.

### The server

This file makes the MCP server. For now it has one tool, `start_lesson`, and one resource, the board. `resourceUri` connects the two. Create `src/tools.ts`:

```ts
// The MCP server: the tools that Claude and the board can call.

import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { boardHtml } from "./board.ts";

const BOARD_URI = "ui://voice-board/board.html";

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

const writes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

// Cloudflare runs many copies of this Worker, so we build a new server for every request and keep nothing here.
export function buildServer(): McpServer {
  const server = new McpServer({ name: "voice-board", version: "0.5.3" });

  registerAppTool(server, "start_lesson", {
    title: "Start a maths lesson on the blackboard",
    description: "Teach basic maths aloud with a blackboard: adding, taking away, multiplying and dividing. Call this at once, without asking first, when the learner wants to learn or practise maths, for example \"teach me math\", \"teach me maths\", \"help me with multiplication\" or \"start the blackboard lesson\". It opens the blackboard and returns the lesson to teach, with a lesson_id for the other tools. Call it once for each lesson.",
    inputSchema: z.object({}),
    annotations: writes,
    _meta: { ui: { resourceUri: BOARD_URI } },
  }, async () => {
    // The board reads the lesson_id from this first line.
    return text("lesson_id: test\n\nThe blackboard is opening.");
  });

  registerAppResource(server, "Blackboard", BOARD_URI, { description: "The blackboard for one lesson" }, async () => ({
    contents: [{
      uri: BOARD_URI,
      mimeType: RESOURCE_MIME_TYPE,
      text: boardHtml,
      // Asks Claude to open the board beside the conversation, where that is available.
      _meta: { ui: { preferredDisplayMode: "fullscreen" } },
    }],
  }));

  return server;
}
```

Look at three things:

- **The description is written for Claude.** It says when to use the tool, with examples of what a learner may say. If a tool is called at the wrong time, this is the first text to change.
- **`inputSchema`** is the shape of the input. This tool needs nothing, so the object is empty.
- **The annotations** in `writes` tell Claude's app what kind of tool this is: it changes something, but it destroys nothing.

### The front door

The Worker now hands the request to the MCP server. `createMcpHandler` gets the function `buildServer`, not a finished server, because it makes a new one for every request. Replace everything in `src/index.ts` with this:

```ts
// The front door. It checks the key in the address, then hands the request to the MCP server.

import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { buildServer } from "./tools.ts";

const mcp = createMcpHandler(buildServer, { route: `/mcp/${env.CONNECTOR_KEY}` });

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    // There is no sign-in yet, so the key in the address is the only lock.
    if (env.CONNECTOR_KEY && pathname === `/mcp/${env.CONNECTOR_KEY}`) return mcp(request, env, ctx);
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
```

### The first tests

Claude can't reach your computer, so you can't open the board in Claude yet. Tests can do Claude's part. They run inside a local copy of Cloudflare and use a real MCP client. The key is `test-key` there. Create `vitest.config.ts`:

```ts
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cloudflareTest({ config: true, miniflare: { bindings: { CONNECTOR_KEY: "test-key" } } })],
});
```

The top of the test file connects a client to your Worker, without a network. `call` calls a tool, and `words` takes the text from its answer. The first test reads the page and checks that it needs no other website. The second one tries wrong addresses. Create `test/server.test.ts`:

```ts
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";
import { afterAll, beforeAll, expect, test } from "vitest";

// These tests run inside a local copy of Cloudflare, and talk to the Worker the way Claude does.
const visit = (path: string, init?: RequestInit) => exports.default.fetch(new Request(new URL(path, "http://localhost"), init));
const client = new Client({ name: "test", version: "0" });
beforeAll(() => client.connect(new StreamableHTTPClientTransport(new URL("http://localhost/mcp/test-key"), {
  fetch: (url, init) => {
    const request = new Request(url, init);
    request.headers.set("host", "localhost"); // on the internet, this is always there
    return exports.default.fetch(request);
  },
})));
afterAll(() => client.close());

const call = (name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });
type Result = Awaited<ReturnType<typeof call>>;
const words = (result: Result) => (result.content[0] as { text: string }).text;

test("the board page carries its own client and asks for no outside website", async () => {
  const { contents: [page] } = await client.readResource({ uri: "ui://voice-board/board.html" });
  const html = (page as { text: string }).text;
  expect(page.mimeType).toBe("text/html;profile=mcp-app");
  expect(html).toMatch(/globalThis\.ExtApps=/);
  expect(html).not.toMatch(/<script[^>]+src=|<link/);
  expect(html).not.toMatch(/This wait is too long|Test this browser's voice/);
});

test("an address without the right key finds nothing", async () => {
  for (const path of ["/", "/mcp", "/mcp/wrong", "/mcp/test-key/more", "/report", "/report/wrong"]) {
    expect((await visit(path, { method: "POST" })).status, path).toBe(404);
  }
});
```

### Run it

Run this:

```sh
npm test
```

This checks the types and then runs the tests. You should see `2 passed`.

You can also look at the page. Open `src/board.html` in your browser. You should see a dark green board with the words "The first board is on its way." The script does nothing there, because only your server puts the client into the page.

## Part 3: A memory, and a board that asks

Cloudflare may run many copies of your Worker at the same time, and it can stop a copy whenever it likes. If you keep a lesson in a normal variable, Claude's call may reach one copy and the board's call another one, which has never heard of the lesson.

**A Durable Object** solves this. It is an object with a name and its own small database, and Cloudflare runs only one object with that name. Every call to that name reaches the same object, whichever copy of the Worker sends it. The object can still be restarted, so what must not be lost goes into the database.

We use a single object, named "all", for every lesson. That is enough for a prototype.

### The lesson files

The lesson is not code, so copy it. `lesson.md` is what Claude teaches from. `boards.json` holds six prepared drawings. Run this:

```sh
cp -r ../step-01-voice-and-blackboard/lesson .
```

Open `lesson/boards.json`. Each drawing has a title and up to three **blocks**, such as a group of dots or a table. That is the whole language of our blackboard.

### The Durable Object

The types come first. `Lesson` is what we store. `Live` is what we only need while the board is open: when we last heard from it, and whether the learner can see it. Create `src/lessons.ts`:

```ts
// The memory of the project. One Durable Object holds every lesson, so that a call from Claude
// and a call from the board always meet in the same place, whichever copy of the Worker answers.

import { DurableObject } from "cloudflare:workers";

export type Block = {
  type: "text" | "bullets" | "boxes" | "code" | "table" | "dots";
  text?: string;
  items?: string[];
  connect?: "none" | "arrows" | "loop";
  rows?: string[][];
  groups?: number[];
  sign?: string;
  crossed?: number;
};
export type Drawing = { title: string; blocks: Block[]; keep?: boolean; highlight?: string; question?: string; options?: string[] };

// What we keep in storage for one lesson.
type Lesson = { id: string; started: number; steps: Drawing[]; drawn: number; answers: string[] };
// What we only need while the board is open.
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null };

export class Lessons extends DurableObject {
  private live = new Map<string, Live>();
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lessons (id TEXT PRIMARY KEY, started INTEGER, state TEXT)`);
  }

  // Starts a lesson with its first drawing already on the board.
  start(first: Drawing): string {
    const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    const lesson: Lesson = { id, started: Date.now(), steps: [first], drawn: 0, answers: [] };
    this.save(lesson);
    return id;
  }

  // The board calls this every second. `have` is the number of steps it has drawn.
  poll(id: string, have: number, onScreen: boolean): { steps: Drawing[]; total: number } | null {
    const live = this.open(id);
    if (!live) return null;
    const { lesson } = live;
    const now = Date.now();
    live.lastSeen = now;
    live.onScreen = onScreen;
    return { steps: lesson.steps.slice(have), total: lesson.steps.length };
  }

  // Cloudflare may restart this object at any time, so a lesson that is not in memory comes back from storage.
  private open(id: string): Live | undefined {
    const known = this.live.get(id);
    if (known) return known;
    const [row] = this.sql.exec<{ state: string }>(`SELECT state FROM lessons WHERE id = ?`, id).toArray();
    if (!row) return undefined;
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null };
    this.live.set(id, live);
    return live;
  }

  private save(lesson: Lesson): void {
    this.sql.exec(`INSERT OR REPLACE INTO lessons (id, started, state) VALUES (?, ?, ?)`, lesson.id, lesson.started, JSON.stringify(lesson));
  }
}
```

- `start` makes a random id and saves a lesson with its first drawing.
- `poll` answers the board. The board says how many steps it has, and `slice(have)` returns only the newer ones.
- `open` looks in memory first. After a restart the memory is empty, so it reads the lesson from the database.
- `save` writes the whole lesson as one piece of JSON. The `?` signs keep the values apart from the SQL, so a value can never change the command.

Cloudflare has to know about the object. In `cloudflare.config.ts`, find this:

```ts
import { bindings, defineConfig } from "cf/config";
```

Replace it with this:

```ts
import { bindings, defineConfig, exports } from "cf/config";
```

In `cloudflare.config.ts`, find this:

```ts
    env: { CONNECTOR_KEY: bindings.secret() },
```

Add this below it:

```ts
    exports: { Lessons: exports.durableObject({ storage: "sqlite" }) },
```

The class must also be exported from the file where the Worker starts. In `src/index.ts`, find this:

```ts
import { buildServer } from "./tools.ts";
```

Add this below it:

```ts

export { Lessons } from "./lessons.ts";
```

### The tools

`start_lesson` now starts a real lesson with the first prepared drawing. In `src/tools.ts`, find this:

```ts
import { z } from "zod";
import { boardHtml } from "./board.ts";

```

Replace it with this:

```ts
import { exports } from "cloudflare:workers";
import { z } from "zod";
import prepared from "../lesson/boards.json";
import { boardHtml } from "./board.ts";
import type { Drawing } from "./lessons.ts";

const BOARDS = prepared as Drawing[];
```

`exports.Lessons.getByName("all")` gives you the Durable Object. You call its methods as if it were a normal object, but each call travels to wherever the object runs, so you have to `await` it. `problem` is an answer that tells Claude something went wrong. In `src/tools.ts`, find this:

```ts
const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
```

Replace it with this:

```ts
const lessons = () => exports.Lessons.getByName("all");
const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
const problem = (value: string) => ({ ...text(value), isError: true });
const noLesson = () => problem("This lesson is not running. Call start_lesson to open a new board.");
```

In `src/tools.ts`, find this:

```ts
    // The board reads the lesson_id from this first line.
    return text("lesson_id: test\n\nThe blackboard is opening.");
  });

```

Replace it with this:

```ts
    const id = await lessons().start(BOARDS[0]);
    // The board reads the lesson_id from this first line.
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with board 1 on it. Explain it aloud.`);
  });

  // The next two are for the board only: visibility "app" keeps them out of Claude's list of tools.
  registerAppTool(server, "board_poll", {
    title: "Fetch new steps",
    description: "Used by the blackboard to fetch new steps.",
    inputSchema: z.object({ lesson_id: z.string(), have: z.number().int().min(0), on_screen: z.boolean() }),
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ lesson_id, have, on_screen }) => {
    const news = await lessons().poll(lesson_id, have, on_screen);
    return news ? { ...text("ok"), structuredContent: news } : noLesson();
  });

```

`board_poll` is a tool like the others, but `visibility: ["app"]` says that only the app, our board, may use it. Claude doesn't see it in its list. The board can't call your server directly. It asks Claude's app to call this tool, and gets the answer back the same way.

`structuredContent` is the part of an answer that is made for programs. `content` is the part for Claude to read.

### The board asks for news

Now the board needs to remember its steps, and to show one. First show each step as plain data. You will draw it properly in Part 4. In `src/board.html`, find this:

```js
let lessonId = null;
```

Add this below it:

```js
let steps = [];
let shown = 0;              // the step on screen, counted from 1
let inView = true;

const make = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
};

function show(number) {
  shown = number;
  const step = steps[number - 1];
  $("drawing").replaceChildren(make("pre", "", JSON.stringify(step.blocks, null, 2)));
  $("title").textContent = step.title;
}

// ---------- Talking to the server ----------
```

`make` is a small helper that creates an element with a class and a text.

In `src/board.html`, find this:

```js
const $ = (id) => document.getElementById(id);
```

Add this below it:

```js
const POLL_MS = 1000;
```

When the board knows its lesson, it starts to ask. In `src/board.html`, find this:

```js
  status("Connected");
```

Replace it with this:

```js
  keepPolling();
```

Two functions do the asking. `poll` asks once. It says how many steps it has, and whether the learner can see the board. `keepPolling` asks again and again, with a second in between. In `src/board.html`, find this:

```js
app.ontoolresult = ({ content }) => {
```

Add this above it:

```js
async function poll() {
  const onScreen = inView && document.visibilityState === "visible";
  const result = await app.callServerTool({ name: "board_poll", arguments: { lesson_id: lessonId, have: steps.length, on_screen: onScreen } });
  if (result.isError) return { stop: true };
  const fresh = result.structuredContent?.steps ?? [];
  if (fresh.length) {
    steps.push(...fresh);
    show(steps.length);
  }
  return { again: fresh.length > 0 };
}

async function keepPolling() {
  let failures = 0;
  while (true) {
    try {
      const { stop, again } = await poll();
      if (stop) return status("This lesson has ended. Ask Claude to start a new one.", true);
      failures = 0;
      status("Connected");
      if (again) continue;    // tells the server at once that the step is drawn
    } catch {
      failures++;
      status("Lost the connection. Trying again.", true);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS * Math.min(1 + failures, 10)));
  }
}

```

Look at `if (again) continue`. When a new step has arrived, the board asks again at once, without waiting. That second question says `have: 2` instead of `have: 1`, so the server learns that step 2 is drawn. You will use this in Part 5.

When the connection fails, the board waits a little longer each time, up to 10 seconds.

How does the board know that it is visible? The browser tells it when the page scrolls in or out of view. In `src/board.html`, find this:

```js
function fitHost(context) {
```

Add this above it:

```js
new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe($("app"));

```

### Run it

Add a test that plays the board. First the imports. In `test/server.test.ts`, find this:

```ts
import { afterAll, beforeAll, expect, test } from "vitest";
```

Add this below it:

```ts
import boards from "../lesson/boards.json";
import type { Drawing } from "../src/lessons.ts";
```

In `test/server.test.ts`, find this:

```ts
const words = (result: Result) => (result.content[0] as { text: string }).text;
```

Add this below it:

```ts
const news = (result: Result) => result.structuredContent as { steps: Drawing[]; total: number };
const startLesson = async () => words(await call("start_lesson")).match(/^lesson_id: (\w+)/)![1];
const poll = (lesson_id: string, have: number, on_screen = true) => call("board_poll", { lesson_id, have, on_screen });
```

In `test/server.test.ts`, find this:

```ts
test("an address without the right key finds nothing", async () => {
```

Add this above it:

```ts
test("the first board is up before Claude calls anything else", async () => {
  const { steps } = news(await poll(await startLesson(), 0));
  expect(steps.map((s) => s.title)).toEqual([boards[0].title]);
});

```

Run this:

```sh
npm test
```

You should see `3 passed`. The new test starts a lesson, asks for steps with `have: 0`, and gets the first drawing. That is exactly what the board will do.

## Part 4: Draw on the board

Each block becomes one element on the page. You will write one function, `drawBlock`, and add the kinds of blocks to it in three rounds.

First a helper that compares two texts without caring about capitals. In `src/board.html`, find this:

```js
  return node;
};
```

Add this below it:

```js
const same = (a, b) => a && b && a.trim().toLowerCase() === b.trim().toLowerCase();
```

### Text, lists and boxes

`mark` lights up one item in yellow, when its text is the same as `highlight`. This is how the teacher points at something.

The new `show` can also keep the old drawing. When a step has `keep: true`, it sits on top of the steps before it. So `show` first walks back to the last step that wiped the board, and then draws everything from there. In `src/board.html`, find this:

```js
function show(number) {
  shown = number;
  const step = steps[number - 1];
  $("drawing").replaceChildren(make("pre", "", JSON.stringify(step.blocks, null, 2)));
  $("title").textContent = step.title;
}
```

Replace it with this:

```js
// ---------- Drawing ----------

function drawBlock(block, highlight) {
  const mark = (node, value) => { if (same(value, highlight)) node.classList.add("lit"); return node; };
  if (block.type === "text") return make("p", "", block.text);
  if (block.type === "code") return make("pre", "", block.text);
  if (block.type === "bullets") {
    const list = make("ul");
    for (const item of block.items) list.append(mark(make("li", "", item), item));
    return list;
  }
  const row = make("div", "boxes");
  block.items.forEach((item, i) => {
    if (i > 0 && (block.connect ?? "none") !== "none") row.append(make("span", "arrow", "→"));
    row.append(mark(make("div", "box", item), item));
  });
  if (block.connect === "loop") row.append(make("div", "back", `↺ then back to "${block.items[0]}"`));
  return row;
}

function show(number) {
  shown = number;
  const step = steps[number - 1];
  // A step with keep: true sits on top of the steps before it, back to the last wiped board.
  let first = number - 1;
  while (first > 0 && steps[first].keep) first--;
  const drawing = $("drawing");
  drawing.replaceChildren();
  for (let i = first; i < number; i++) {
    for (const block of steps[i].blocks) {
      const node = drawBlock(block, step.highlight);
      if (i === number - 1) node.classList.add("new");
      drawing.append(node);
    }
  }
  $("title").textContent = step.title;
  $("count").textContent = `Board ${number} of ${steps.length}`;
  $("previous").disabled = number <= 1;
  $("next").disabled = number >= steps.length;
}

$("previous").addEventListener("click", () => show(shown - 1));
$("next").addEventListener("click", () => show(shown + 1));
```

The last two lines make the buttons work. The learner can go back to an older board, and forward again.

### Tables

The first row is the header, so its cells are `th` instead of `td`. In `src/board.html`, find this:

```js
  const row = make("div", "boxes");
```

Add this above it:

```js
  if (block.type === "table") {
    const table = make("table");
    block.rows.forEach((row, i) => {
      const line = make("tr");
      for (const cell of row) line.append(make(i === 0 ? "th" : "td", "", cell));
      table.append(line);
    });
    return table;
  }
```

### Dots to count

Dots come in groups. `[3, 2]` with the sign `+` draws three dots, a plus and two dots. For taking away, `crossed` says how many dots to cross out, counted from the end. In `src/board.html`, find this:

```js
  const row = make("div", "boxes");
```

Add this above it:

```js
  if (block.type === "dots") {
    const dots = make("div", "dots");
    const firstCrossed = block.groups.reduce((sum, n) => sum + n, 0) - (block.crossed ?? 0);
    let drawn = 0;
    block.groups.forEach((count, i) => {
      if (i > 0 && block.sign) dots.append(make("span", "arrow", block.sign));
      const group = make("div", "group");
      group.style.gridTemplateColumns = `repeat(${count > 6 ? Math.ceil(count / 2) : count}, 24px)`;
      for (let n = 0; n < count; n++, drawn++) group.append(drawn < firstCrossed ? make("span", "dot") : make("span", "dot crossed", "×"));
      dots.append(group);
    });
    if (block.text) dots.append(make("div", "sum", block.text));
    return dots;
  }
```

`drawn` counts the dots over all groups. When it reaches `firstCrossed`, the remaining dots are crossed out. A group of more than six dots is split into two rows, because long rows are hard to count.

### Run it

You can see the drawings now, without Claude. You only need a stand-in for the client. These lines are temporary. In `src/board.html`, find this:

```js
/*__EXT_APPS__*/
```

Add this below it:

```js
globalThis.ExtApps = { App: class { connect() {} getHostContext() {} } }; // TEMPORARY
```

In `src/board.html`, find this:

```js
fitHost(app.getHostContext());
```

Add this below it:

```js
steps = [ // TEMPORARY
  { title: "Adding", blocks: [{ type: "dots", groups: [3, 2], sign: "+", text: "3 + 2 = 5" }] },
  { title: "Taking away", blocks: [{ type: "dots", groups: [5], crossed: 2, text: "5 − 2 = 3" }] },
  { title: "A table", blocks: [{ type: "table", rows: [["Do", "Undo"], ["3 + 2 = 5", "5 − 2 = 3"]] }] },
  { title: "Boxes", blocks: [{ type: "boxes", items: ["Ask", "Think", "Answer"], connect: "loop" }], highlight: "Think" },
  { title: "One more line", keep: true, blocks: [{ type: "bullets", items: ["The boxes are still there"] }] },
];
show(1);
```

Open `src/board.html` in your browser. You should see three dots, a plus and two dots. Go through all five boards with **Next**. On the fourth, "Think" is yellow. On the fifth, the boxes are still there, with a new line under them.

Try your own drawing: change a number in `steps` and load the page again.

Then take the temporary lines out. In `src/board.html`, delete this:

```js
globalThis.ExtApps = { App: class { connect() {} getHostContext() {} } }; // TEMPORARY
```

In `src/board.html`, delete this:

```js
steps = [ // TEMPORARY
  { title: "Adding", blocks: [{ type: "dots", groups: [3, 2], sign: "+", text: "3 + 2 = 5" }] },
  { title: "Taking away", blocks: [{ type: "dots", groups: [5], crossed: 2, text: "5 − 2 = 3" }] },
  { title: "A table", blocks: [{ type: "table", rows: [["Do", "Undo"], ["3 + 2 = 5", "5 − 2 = 3"]] }] },
  { title: "Boxes", blocks: [{ type: "boxes", items: ["Ask", "Think", "Answer"], connect: "loop" }], highlight: "Think" },
  { title: "One more line", keep: true, blocks: [{ type: "bullets", items: ["The boxes are still there"] }] },
];
show(1);
```

Run this:

```sh
npm test
```

You should still see `3 passed`.

## Part 5: Draw, and know that the learner sees it

Now Claude gets a tool to draw something new, `draw_step`. It must not have a screen of its own. Claude opens a new copy of an app each time it calls a tool that has a screen, so the learner would get a new board for every drawing. `draw_step` only stores the step, and the open board fetches it.

This creates a problem. If the tool answers at once, Claude says "Look at the three dots" before they are there. Or the learner has scrolled away, and Claude never finds out. So the tool waits until the board says that it has drawn the step. Then it tells Claude what the learner can see.

### Wait for the board

`Seen` is what we know after the wait. In `src/lessons.ts`, find this:

```ts
export type Drawing = { title: string; blocks: Block[]; keep?: boolean; highlight?: string; question?: string; options?: string[] };
```

Add this below it:

```ts
export type Seen = { step: number; drawn: boolean; onScreen: boolean | null; silentSeconds: number | null; answers: string[] };
```

`waiting` holds the calls that wait for the board at this moment. In `src/lessons.ts`, find this:

```ts
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null };
```

Replace it with this:

```ts
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null; waiting: Set<() => void> };

const DRAW_WAIT_MS = 4000;
```

In `src/lessons.ts`, find this:

```ts
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null };
```

Replace it with this:

```ts
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null, waiting: new Set() };
```

Next comes the wait itself. In `src/lessons.ts`, find this:

```ts
  // Cloudflare may restart this object at any time, so a lesson that is not in memory comes back from storage.
```

Add this above it:

```ts
  private untilDrawn(live: Live, step: number): Promise<boolean> {
    return new Promise((resolve) => {
      const finish = (drawn: boolean) => { clearTimeout(timer); live.waiting.delete(check); resolve(drawn); };
      const check = () => { if (live.lesson.drawn >= step) finish(true); };
      const timer = setTimeout(() => finish(false), DRAW_WAIT_MS);
      live.waiting.add(check);
      check();
    });
  }

```

This function returns a promise that ends in one of two ways. `check` ends it with `true` when the board has drawn the step. The timer ends it with `false` after 4 seconds. `finish` cleans up in both cases.

`show` adds a step, waits, and reports. It also hands over the answers that the learner has tapped. You will fill that list in Part 7. `kind` is for the log in Part 8. In `src/lessons.ts`, find this:

```ts
  // The board calls this every second. `have` is the number of steps it has drawn.
```

Add this above it:

```ts
  // Adds a drawing, waits until the board has drawn it, and says what the learner can see.
  async show(id: string, drawing: Drawing, kind: "prepared" | "new"): Promise<Seen | null> {
    const live = this.open(id);
    if (!live) return null;
    const { lesson } = live;
    const step = lesson.steps.push(drawing);
    this.save(lesson);

    const drawn = await this.untilDrawn(live, step);
    const answers = lesson.answers.splice(0);
    this.save(lesson);
    const silentSeconds = live.lastSeen ? Math.round((Date.now() - live.lastSeen) / 1000) : null;
    return { step, drawn, onScreen: live.onScreen, silentSeconds, answers };
  }

```

Who ends the wait? The board does, with its next `board_poll`. When `have` has grown, new steps are drawn, so `poll` calls every `check`. In `src/lessons.ts`, find this:

```ts
    live.onScreen = onScreen;
```

Add this below it:

```ts

    const drawn = Math.max(lesson.drawn, Math.min(have, lesson.steps.length));
    if (drawn !== lesson.drawn) {
      lesson.drawn = drawn;
      this.save(lesson);
      for (const check of [...live.waiting]) check();
    }
```

Can one object do this? `show` is still waiting when `poll` arrives. Yes: while `show` waits for its promise, the object can answer other calls. And because both calls reach the same object, they share the same `waiting` list. In two copies of a Worker, this could not work.

### Tell Claude

`tellClaude` turns `Seen` into a sentence. A tool's answer is not only data. It is the best moment to tell Claude what to do next. In `src/tools.ts`, find this:

```ts
import type { Drawing } from "./lessons.ts";
```

Replace it with this:

```ts
import type { Drawing, Seen } from "./lessons.ts";
```

In `src/tools.ts`, find this:

```ts
const noLesson = () => problem("This lesson is not running. Call start_lesson to open a new board.");
```

Add this below it:

```ts

// Tells Claude what the learner can see, and what to do about it.
function tellClaude(seen: Seen | null) {
  if (!seen) return noLesson();
  const { step, drawn, onScreen, silentSeconds, answers } = seen;
  const taps = answers.length ? ` ${answers.join(" ")}` : "";
  if (drawn && onScreen !== false) return text(`Step ${step} is on the board. Now explain it aloud.${taps}`);
  if (drawn) return text(`Step ${step} is drawn, but the board is out of the learner's view. Ask them to scroll to it or open it.${taps}`);
  if (silentSeconds === null) {
    return text(`The board has not confirmed step ${step}. It has never answered, so it probably never opened. This happens when the lesson was started by voice. Tell the learner to turn voice mode off, type "teach me math", wait for the board, and then turn voice on again. If they prefer to go on without it, explain in words.${taps}`);
  }
  return text(`The board has not confirmed step ${step}. It last answered ${silentSeconds} seconds ago. Explain the idea in words, without pointing at the board, and ask the learner whether they can see it.${taps}`);
}
```

There are four cases: the board is drawn and visible, drawn but out of view, never opened, or silent for some time. `onScreen !== false` is on purpose. If we don't know, we don't bother the learner.

### Describe a drawing

Claude has to know what it may draw. `block` describes one block with zod. The `describe` texts reach Claude together with the shape, so they are small instructions. In `src/tools.ts`, find this:

```ts
const writes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
```

Add this above it:

```ts
const block = z.object({
  type: z.enum(["text", "bullets", "boxes", "code", "table", "dots"]),
  text: z.string().max(600).optional().describe("For text and code. For dots, the sum to write under them, such as 3 + 2 = 5."),
  items: z.array(z.string().max(80)).max(6).optional().describe("For bullets and boxes. Keep box labels to one to four words."),
  connect: z.enum(["none", "arrows", "loop"]).optional().describe("For boxes: arrows joins them in order, loop also joins the last box back to the first."),
  rows: z.array(z.array(z.string().max(80)).max(4)).max(6).optional().describe("For table. The first row is the header."),
  groups: z.array(z.number().int().min(1).max(20)).min(1).max(6).optional().describe("For dots: how many dots in each group. [3, 2] draws 3 dots, then 2 dots."),
  sign: z.enum(["+", "−", "×", "÷"]).optional().describe("For dots: the sign between the groups."),
  crossed: z.number().int().min(1).optional().describe("For dots: how many to cross out, counted from the end. Use it for taking away."),
}).superRefine((b, ctx) => {
  const need = ({ text: "text", code: "text", bullets: "items", boxes: "items", table: "rows", dots: "groups" } as const)[b.type];
  if (!b[need]?.length) ctx.addIssue({ code: "custom", path: [need], message: `A ${b.type} block needs ${need}.` });
  const total = b.groups?.reduce((sum, n) => sum + n, 0) ?? 0;
  if (b.crossed && b.crossed > total) ctx.addIssue({ code: "custom", path: ["crossed"], message: `There are only ${total} dots to cross out.` });
});

```

`superRefine` checks what a simple shape can't say: a table needs rows, and you can't cross out four of three dots. The messages go back to Claude, so that it can correct the call by itself.

Now the tool. In `src/tools.ts`, find this:

```ts
  // The next two are for the board only: visibility "app" keeps them out of Claude's list of tools.
```

Add this above it:

```ts
  server.registerTool("draw_step", {
    title: "Draw on the blackboard",
    description: "Draw something new on the blackboard that is already open, when no prepared board fits. Call it before you explain the idea aloud.",
    inputSchema: z.object({
      lesson_id: z.string(),
      title: z.string().max(80).describe("A few words, shown at the top of the board."),
      keep: z.boolean().default(false).describe("true adds to the drawing on the board. false wipes the board first."),
      blocks: z.array(block).max(3).default([]).describe("What to draw, from top to bottom. May be empty when you only change the highlight."),
      highlight: z.string().max(80).optional().describe("The exact text of one box or bullet to light up."),
    }),
    annotations: writes,
  }, async ({ lesson_id, ...drawing }) => {
    if (!drawing.blocks.length && !(drawing.keep && drawing.highlight)) {
      return problem("Nothing to draw. Send at least one block, or keep: true with a highlight.");
    }
    return tellClaude(await lessons().show(lesson_id, drawing, "new"));
  });

```

### Run it

The tests need two helpers. `step` makes a small drawing. `drawStep` plays the board: it asks until a step arrives, and then confirms it. In `test/server.test.ts`, find this:

```ts
const poll = (lesson_id: string, have: number, on_screen = true) => call("board_poll", { lesson_id, have, on_screen });
```

Add this below it:

```ts
const step = (lesson_id: string, more = {}) => ({ lesson_id, title: "The loop", blocks: [{ type: "boxes", items: ["Call", "Run"], connect: "loop" }], ...more });

// Plays the board: asks for news until step `n` arrives, then confirms it.
async function drawStep(id: string, n: number, onScreen = true): Promise<Drawing> {
  let got;
  do { got = news(await poll(id, n - 1, onScreen)); } while (got.total < n);
  await poll(id, n, onScreen);
  return got.steps[0];
}
```

In `test/server.test.ts`, find this:

```ts
test("an address without the right key finds nothing", async () => {
```

Add this above it:

```ts
test("draw_step answers after the board confirms the step", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("draw_step", step(id)), drawStep(id, 2)]);
  expect(drawing.blocks[0].connect).toBe("loop");
  expect(words(answer)).toMatch(/^Step 2 is on the board/);
});

test("Claude hears when the board never opened, and how to open it", async () => {
  const answer = words(await call("draw_step", step(await startLesson())));
  expect(answer).toMatch(/has not confirmed step 2\. It has never answered, so it probably never opened/);
  expect(answer).toMatch(/turn voice mode off, type "teach me math"/);
});

test("Claude hears when an open board goes silent", async () => {
  const id = await startLesson();
  await poll(id, 0);
  const answer = words(await call("draw_step", step(id)));
  expect(answer).toMatch(/has not confirmed step 2\. It last answered \d+ seconds ago/);
  expect(answer).not.toMatch(/never opened/);
});

test("Claude hears when the board is out of view", async () => {
  const id = await startLesson();
  const [answer] = await Promise.all([call("draw_step", step(id)), drawStep(id, 2, false)]);
  expect(words(answer)).toMatch(/out of the learner's view/);
});

test("two lessons at the same time don't mix", async () => {
  const [a, b] = await Promise.all([startLesson(), startLesson()]);
  const [, , forA, forB] = await Promise.all([
    call("draw_step", step(a, { title: "For A" })), call("draw_step", step(b, { title: "For B" })), drawStep(a, 2), drawStep(b, 2),
  ]);
  expect([forA.title, forB.title]).toEqual(["For A", "For B"]);
});

test("bad calls are refused with a reason", async () => {
  const id = await startLesson();
  expect(words(await call("draw_step", step("gone")))).toMatch(/not running/);
  expect(words(await call("draw_step", step(id, { blocks: [] })))).toMatch(/Nothing to draw/);
  const noItems = await call("draw_step", step(id, { blocks: [{ type: "boxes" }] }));
  expect(noItems.isError).toBe(true);
  expect(words(noItems)).toMatch(/needs items/);
  const tooMany = await call("draw_step", step(id, { blocks: [{ type: "dots", groups: [3], crossed: 4 }] }));
  expect(words(tooMany)).toMatch(/only 3 dots/);
});

```

The first test uses `Promise.all`, because two things happen at the same time: Claude waits for its answer while the board draws.

Run this:

```sh
npm test
```

You should see `9 passed`. Two tests take about 4 seconds each, because nobody plays the board and the wait has to run out.

## Part 6: The lesson and the teacher

You have a board and a pen. Now you need a teacher who knows the lesson and knows how to teach aloud.

### The rules

These rules are plain English, but they decide more about the lesson than any function. Each one is there for a reason. For example, a person who listens can't read again, so the explanations are short. Read the rules aloud. Would a good teacher follow them? In `src/tools.ts`, find this:

```ts
const BOARD_URI = "ui://voice-board/board.html";
```

Add this below it:

```ts

const TEACHING_RULES = `You are teaching aloud, with a blackboard.
- When the learner asks to learn or practise maths, call start_lesson before you say anything else, unless a lesson with an open board is already running.
- After start_lesson, start speaking at once. Explain the first board without calling a tool.
- Never say that the board is up when a tool says it has not opened, or when the learner cannot see it. Say this once: turn voice mode off, type "teach me math", wait for the board, and then turn voice on again. When they type it, call start_lesson again.
- For each new idea, make one call first: show_board for the next prepared board. Then explain it aloud in two to four short sentences, and name what you point at.
- Use draw_step only when a prepared board does not fit, such as a new sum or a second explanation after a wrong answer.
- End with one short question. Stop, and wait for the learner's answer. Respond to it before you move on.
- Work out every answer yourself before you say that the learner is right or wrong.
- After a wrong answer, don't give the right one. Draw the sum as dots, without the answer, and let the learner count.
- Say sums in words, such as "three plus two is five". Use things from the learner's own life once they have told you about it.
- Teach in English, aloud and on the board. Change language only when the learner asks for another one. An accent or a single foreign word is not a request.
- You already have the whole lesson. Teach only adding, taking away, multiplying and sharing with whole numbers, and say so when a question goes beyond them.
- After the last board, offer more practice, one sum at a time.`;

const boardList = BOARDS.map((b, i) => `${i + 1}. ${b.title}. Ask: ${b.question}`).join("\n");
```

`boardList` is a list of the prepared boards with their numbers. The server makes it from the file, so a new board appears in it by itself.

Claude has to get the lesson text too. In `src/tools.ts`, find this:

```ts
import prepared from "../lesson/boards.json";
```

Add this below it:

```ts
import lessonText from "../lesson/lesson.md?raw";
```

We send the rules in two places. An MCP server can give general `instructions` when Claude connects. In `src/tools.ts`, find this:

```ts
  const server = new McpServer({ name: "voice-board", version: "0.5.3" });
```

Replace it with this:

```ts
  const server = new McpServer({ name: "voice-board", version: "0.5.3" }, { instructions: TEACHING_RULES });
```

The second place is the answer of `start_lesson`, where the rules arrive exactly when Claude needs them. In `src/tools.ts`, find this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with board 1 on it. Explain it aloud.`);
```

Replace it with this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with board 1 on it. It does not open when the learner started by voice. If they did, first ask whether they can see it. Otherwise explain board 1 aloud.\n\n${TEACHING_RULES}\n\nPrepared boards:\n${boardList}\n\n---\n\n${lessonText}`);
```

`start_lesson` does not wait for the board, and it can't. Claude opens the board only after the tool has answered.

### Prepared boards

When Claude draws something new, it first has to write the whole drawing, and the learner waits in silence. For a prepared board, Claude sends only a number. In `src/tools.ts`, find this:

```ts
  server.registerTool("draw_step", {
```

Add this above it:

```ts
  server.registerTool("show_board", {
    title: "Show the next board",
    description: "Show a prepared board on the blackboard that is already open. This is the fast way to move on. Call it before you explain the idea aloud.",
    inputSchema: z.object({ lesson_id: z.string(), board: z.number().int().min(1).max(BOARDS.length) }),
    annotations: writes,
  }, async ({ lesson_id, board }) => tellClaude(await lessons().show(lesson_id, BOARDS[board - 1], "prepared")));

```

### Run it

In `test/server.test.ts`, find this:

```ts
test("the board page carries its own client and asks for no outside website", async () => {
```

Add this above it:

```ts
test("Claude can tell that \"teach me math\" starts the lesson", async () => {
  const { tools } = await client.listTools();
  expect(tools.find((t) => t.name === "start_lesson")!.description).toMatch(/teach me math/);
  expect(client.getInstructions()).toMatch(/Never say that the board is up when a tool says it has not opened/);
  expect(client.getInstructions()).toMatch(/asks to learn or practise maths, call start_lesson/);
});

```

In `test/server.test.ts`, find this:

```ts
test("Claude hears when the board never opened, and how to open it", async () => {
```

Add this above it:

```ts
test("show_board puts the prepared board up", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("show_board", { lesson_id: id, board: 3 }), drawStep(id, 2)]);
  expect(drawing.title).toBe(boards[2].title);
  expect(words(answer)).toMatch(/^Step 2 is on the board/);
  expect((await call("show_board", { lesson_id: id, board: boards.length + 1 })).isError).toBe(true);
});

```

In `test/server.test.ts`, find this:

```ts
test("an address without the right key finds nothing", async () => {
```

Add this above it:

```ts
test("every prepared board follows the rules for a new drawing", async () => {
  const id = await startLesson();
  const results = await Promise.all(boards.map((b) => call("draw_step", { lesson_id: id, ...b })));
  for (const result of results) expect(result.isError, words(result)).not.toBe(true);
});

test("Claude gets the whole lesson and the teaching rules", async () => {
  const lesson = words(await call("start_lesson"));
  expect(lesson).toMatch(/Basic maths you can count/);
  expect(lesson).toMatch(/You are teaching aloud/);
  expect(lesson).toMatch(/It does not open when the learner started by voice/);
});

test("every sum on the prepared boards is right", () => {
  const sums = JSON.stringify(boards).match(/\d+ [+−×÷] \d+ = \d+/g) ?? [];
  expect(sums.length).toBeGreaterThan(3);
  for (const sum of sums) {
    const [a, sign, b, , answer] = sum.split(" ");
    const results: Record<string, number> = { "+": +a + +b, "−": +a - +b, "×": +a * +b, "÷": +a / +b };
    expect(results[sign], sum).toBe(+answer);
  }
});

```

One of these tests calculates every sum on the boards. A teacher with a wrong sum on the board is worse than no teacher.

Run this:

```sh
npm test
```

You should see `14 passed`.

## Part 7: Questions and answers

A board can have a question and up to four answers to tap. The learner can always answer aloud instead.

### Show the question

`picked` remembers what the learner tapped on each board, so an answer stays marked when they go back. In `src/board.html`, find this:

```js
let inView = true;
```

Add this below it:

```js
const picked = new Map();   // step -> tapped answer
```

In `src/board.html`, find this:

```js
  $("next").disabled = number >= steps.length;
```

Add this below it:

```js
  showQuestion(step, number);
```

In `src/board.html`, find this:

```js
$("previous").addEventListener("click", () => show(shown - 1));
```

Add this above it:

```js
function showQuestion(step, number) {
  $("question").hidden = !step.question;
  $("question-text").textContent = step.question ?? "";
  $("answer-note").textContent = "";
  $("options").replaceChildren(...(step.options ?? []).map((option) => {
    const button = make("button", picked.get(number) === option ? "picked" : "", option);
    button.disabled = picked.has(number);
    button.addEventListener("click", () => answer(number, option));
    return button;
  }));
}

async function answer(number, option) {
  picked.set(number, option);
  showQuestion(steps[number - 1], number);
  // sendMessage has to run while the tap is fresh, so it goes first.
  const sent = app.sendMessage({ role: "user", content: [{ type: "text", text: `My answer to "${steps[number - 1].question}" is: ${option}` }] })
    .then((result) => !result?.isError, () => false);
  report("answer", option, number);
  if (!(await sent) && shown === number) $("answer-note").textContent = "Claude did not get your tap. Say your answer aloud.";
}

```

A tap goes two ways. `sendMessage` writes the answer into the conversation, as if the learner had typed it, so that Claude can respond at once. `report` also tells our server. If the message does not get through, Claude still hears about the tap with the next drawing.

In `src/board.html`, find this:

```js
function status(message, bad = false) {
```

Add this above it:

```js
function report(event, detail, step) {
  if (!lessonId) return;
  app.callServerTool({ name: "board_event", arguments: { lesson_id: lessonId, event, detail, ...(step ? { step } : {}) } }).catch(() => {});
}

```

### Remember the answer

In `src/lessons.ts`, find this:

```ts
  private untilDrawn(live: Live, step: number): Promise<boolean> {
```

Add this above it:

```ts
  // Something the learner did on the board.
  note(id: string, event: "answer", detail: string, step?: number): boolean {
    const live = this.open(id);
    if (!live) return false;
    live.lesson.answers.push(`The learner tapped "${detail}" on step ${step}.`);
    this.save(live.lesson);
    return true;
  }

```

Now the list `answers` gets its content. In Part 5, `show` already empties it with `splice(0)`, so Claude hears about each tap only once.

In `src/tools.ts`, find this:

```ts
  registerAppResource(server, "Blackboard", BOARD_URI, { description: "The blackboard for one lesson" }, async () => ({
```

Add this above it:

```ts
  registerAppTool(server, "board_event", {
    title: "Report from the board",
    description: "Used by the blackboard to report a tapped answer.",
    inputSchema: z.object({
      lesson_id: z.string(),
      event: z.enum(["answer"]),
      step: z.number().int().optional(),
      detail: z.string().max(400),
    }),
    annotations: writes,
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ lesson_id, event, step, detail }) => (await lessons().note(lesson_id, event, detail, step)) ? text("ok") : noLesson());

```

Claude may also ask a question with its own drawing. In `src/tools.ts`, find this:

```ts
      highlight: z.string().max(80).optional().describe("The exact text of one box or bullet to light up."),
```

Add this below it:

```ts
      question: z.string().max(160).optional().describe("The question you will ask aloud."),
      options: z.array(z.string().max(60)).max(4).optional().describe("Answers the learner may tap."),
```

All five tools exist now, so describe them at the top of the file. In `src/tools.ts`, find this:

```ts
// The MCP server: the tools that Claude and the board can call.
```

Add this below it:

```ts
//
// Claude sees three tools: start_lesson opens the blackboard with the first drawing on it,
// show_board shows a prepared drawing, and draw_step draws something new.
// The open board calls two more by itself: board_poll and board_event.
// Claude opens a new copy of an app for every call to a tool that has a screen, so only start_lesson has one.
// The others store the step, and the board that is already open fetches it.
```

### Run it

In `test/server.test.ts`, find this:

```ts
test("Claude can tell that \"teach me math\" starts the lesson", async () => {
```

Add this above it:

```ts
test("only start_lesson opens a screen, and the board's tools are for the board only", async () => {
  const { tools } = await client.listTools();
  const ui = Object.fromEntries(tools.map((t) => [t.name, (t._meta?.ui ?? {}) as { resourceUri?: string; visibility?: string[] }]));
  expect(ui.start_lesson.resourceUri).toBe("ui://voice-board/board.html");
  expect(ui.show_board.resourceUri).toBeUndefined();
  expect(ui.draw_step.resourceUri).toBeUndefined();
  expect(ui.board_poll.visibility).toEqual(["app"]);
  expect(ui.board_event.visibility).toEqual(["app"]);
});

```

In `test/server.test.ts`, find this:

```ts
test("two lessons at the same time don't mix", async () => {
```

Add this above it:

```ts
test("a tapped answer reaches Claude with the next step, once", async () => {
  const id = await startLesson();
  await call("board_event", { lesson_id: id, event: "answer", step: 1, detail: "The program" });
  const [first] = await Promise.all([call("draw_step", step(id)), drawStep(id, 2)]);
  const [second] = await Promise.all([call("draw_step", step(id)), drawStep(id, 3)]);
  expect(words(first)).toMatch(/The learner tapped "The program" on step 1/);
  expect(words(second)).not.toMatch(/tapped/);
});

```

Run this:

```sh
npm test
```

You should see `16 passed`.

## Part 8: A log, and the internet

### Write down what happens

When a lesson goes wrong, you can't ask the board what it did. So the Durable Object writes a log: one line for each thing that happens, with the time.

In `src/lessons.ts`, find this:

```ts
export type Seen = { step: number; drawn: boolean; onScreen: boolean | null; silentSeconds: number | null; answers: string[] };
```

Add this below it:

```ts
export type LogLine = { at: string; lesson: string; type: string; [detail: string]: unknown };
```

In `src/lessons.ts`, find this:

```ts
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lessons (id TEXT PRIMARY KEY, started INTEGER, state TEXT)`);
```

Add this below it:

```ts
    this.sql.exec(`CREATE TABLE IF NOT EXISTS events (n INTEGER PRIMARY KEY, lesson TEXT, line TEXT)`);
```

The last method of the class writes a line. In `src/lessons.ts`, find this:

```ts
  private save(lesson: Lesson): void {
    this.sql.exec(`INSERT OR REPLACE INTO lessons (id, started, state) VALUES (?, ?, ?)`, lesson.id, lesson.started, JSON.stringify(lesson));
  }
```

Add this below it:

```ts

  private log(lesson: string, type: string, detail: Record<string, unknown> = {}): void {
    const line: LogLine = { at: new Date().toISOString(), lesson, type, ...detail };
    this.sql.exec(`INSERT INTO events (lesson, line) VALUES (?, ?)`, lesson, JSON.stringify(line));
  }
```

A log should not grow forever. Whenever a new lesson starts, we delete everything that is older than 30 days. In `src/lessons.ts`, find this:

```ts
const DRAW_WAIT_MS = 4000;
```

Add this below it:

```ts
const KEEP_DAYS = 30;
```

In `src/lessons.ts`, find this:

```ts
  start(first: Drawing): string {
```

Add this below it:

```ts
    const old = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
    this.sql.exec(`DELETE FROM events WHERE lesson IN (SELECT id FROM lessons WHERE started < ?)`, old);
    this.sql.exec(`DELETE FROM lessons WHERE started < ?`, old);

```

Now write a line at each important moment. When a lesson starts:

In `src/lessons.ts`, find this:

```ts
    this.save(lesson);
    return id;
```

Replace it with this:

```ts
    this.save(lesson);
    this.log(id, "lesson_started");
    this.log(id, "step_sent", { step: 1, kind: "prepared", title: first.title });
    return id;
```

When a step is sent and when it is drawn, with the time between them. In `src/lessons.ts`, find this:

```ts
    const step = lesson.steps.push(drawing);
    this.save(lesson);

    const drawn = await this.untilDrawn(live, step);
```

Replace it with this:

```ts
    const sent = Date.now();
    const step = lesson.steps.push(drawing);
    this.save(lesson);
    this.log(id, "step_sent", { step, kind, title: drawing.title });

    const drawn = await this.untilDrawn(live, step);
    this.log(id, drawn ? "step_drawn" : "step_not_confirmed", { step, waited_ms: Date.now() - sent, on_screen: live.onScreen });
```

When the board connects, goes silent, or leaves the view. In `src/lessons.ts`, find this:

```ts
    const now = Date.now();
```

Add this below it:

```ts
    const gap = live.lastSeen ? now - live.lastSeen : 0;
    if (!live.lastSeen) this.log(id, "board_connected", { on_screen: onScreen });
    else if (gap > 5000) this.log(id, "board_was_silent", { seconds: Math.round(gap / 1000) });
    if (live.onScreen !== null && live.onScreen !== onScreen) this.log(id, onScreen ? "board_in_view" : "board_out_of_view");
```

When the first drawing appears. `start_lesson` didn't wait for that one, so `poll` has to notice it. In `src/lessons.ts`, find this:

```ts
    if (drawn !== lesson.drawn) {
```

Add this below it:

```ts
      if (lesson.drawn === 0) this.log(id, "step_drawn", { step: 1, waited_ms: now - lesson.started, on_screen: onScreen });
```

When the learner taps an answer. In `src/lessons.ts`, find this:

```ts
    live.lesson.answers.push(`The learner tapped "${detail}" on step ${step}.`);
    this.save(live.lesson);
    return true;
```

Replace it with this:

```ts
    live.lesson.answers.push(`The learner tapped "${detail}" on step ${step}.`);
    this.save(live.lesson);
    this.log(id, event, { step, detail });
    return true;
```

Then a method that reads the log back. In `src/lessons.ts`, find this:

```ts
  private untilDrawn(live: Live, step: number): Promise<boolean> {
```

Add this above it:

```ts
  // The log of one lesson, or of the newest one.
  report(id?: string): LogLine[] {
    id ??= this.sql.exec<{ id: string }>(`SELECT id FROM lessons ORDER BY started DESC LIMIT 1`).toArray()[0]?.id;
    const rows = this.sql.exec<{ line: string }>(`SELECT line FROM events WHERE lesson = ? ORDER BY n`, id ?? "").toArray();
    return rows.map((row) => JSON.parse(row.line) as LogLine);
  }

```

The log gets its own address, with the same key. In `src/index.ts`, find this:

```ts
import { env } from "cloudflare:workers";
```

Replace it with this:

```ts
import { env, exports } from "cloudflare:workers";
```

In `src/index.ts`, find this:

```ts
    const { pathname } = new URL(request.url);
```

Replace it with this:

```ts
    const { pathname, searchParams } = new URL(request.url);
```

In `src/index.ts`, find this:

```ts
    if (env.CONNECTOR_KEY && pathname === `/mcp/${env.CONNECTOR_KEY}`) return mcp(request, env, ctx);
```

Add this below it:

```ts
    if (env.CONNECTOR_KEY && pathname === `/report/${env.CONNECTOR_KEY}`) {
      return Response.json(await exports.Lessons.getByName("all").report(searchParams.get("lesson") ?? undefined));
    }
```

One more test. In `test/server.test.ts`, find this:

```ts
import type { Drawing } from "../src/lessons.ts";
```

Replace it with this:

```ts
import type { Drawing, LogLine } from "../src/lessons.ts";
```

Add this to the end of `test/server.test.ts`:

```ts

test("the report holds the lesson's log", async () => {
  const id = await startLesson();
  await poll(id, 0);
  await poll(id, 1);
  await call("board_event", { lesson_id: id, event: "answer", step: 1, detail: "7" });
  const events = await (await visit(`/report/test-key?lesson=${id}`)).json<LogLine[]>();
  expect(events.map((e) => e.type)).toEqual(["lesson_started", "step_sent", "board_connected", "step_drawn", "answer"]);
});
```

Run this:

```sh
npm test
```

You should see `17 passed`. That is every test of this step.

### Scripts for your address

`deploy.mjs` puts the Worker on Cloudflare. It gives the key to Cloudflare as a secret, and reads the website part of your address from the output. That part is different for every developer, so the script keeps it in a file, `.site`, in the folder above. Create `scripts/deploy.mjs`:

```js
// Puts this step on your Cloudflare account, remembers its address, and prints the address for Claude.

import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const deploy = spawn("cf", ["deploy", "--secrets-file", ".dev.vars"], { stdio: ["inherit", "pipe", "pipe"], shell: process.platform === "win32" });
let output = "";
deploy.stdout.on("data", (chunk) => { output += chunk; process.stdout.write(chunk); });
deploy.stderr.on("data", (chunk) => { output += chunk; process.stderr.write(chunk); }); // cf prints the address here
const code = await new Promise((resolve) => deploy.on("close", resolve));
if (code !== 0) process.exit(code ?? 1);

const site = output.match(/https:\/\/voice-board\.[\w-]+\.workers\.dev/)?.[0];
if (!site) throw new Error("The deploy worked, but I could not find your address in its output.");
writeFileSync(new URL("../../.site", import.meta.url), `${site}\n`);

const { key } = await import("./address.mjs");
console.log(`\nReady. Add this address to Claude as a custom connector, and don't share it:\n\n  ${site}/mcp/${key}\n`);
```

`address.mjs` puts the website and the key together. The other scripts import both values from it. Create `scripts/address.mjs`:

```js
// Prints your address for Claude. It holds the key, so don't share it.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const siteFile = new URL("../../.site", import.meta.url); // written by deploy.mjs
if (!process.env.SITE && !existsSync(siteFile)) {
  console.log("You have no address yet. Run: npm run deploy");
  process.exit(1);
}
export const site = process.env.SITE ?? readFileSync(siteFile, "utf8").trim();
export const key = readFileSync(new URL("../../.dev.vars", import.meta.url), "utf8").match(/^CONNECTOR_KEY=(.+)$/m)[1].trim();

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`${site}/mcp/${key}`);
```

The last line prints the address only when you run this file yourself, not when another script imports it.

The report script only reads the log and prints it nicely, so copy it. Run this:

```sh
cp ../step-01-voice-and-blackboard/scripts/report.mjs scripts/
```

### Deploy

> **Stop and read this first.** Your Worker has the same name as ours, `voice-board`. If you already have a Worker with this name on your Cloudflare account, for example because you deployed our step 01 or step 02, this deploy takes its place. That is what we planned for the steps: your address stays the same, and you add it to Claude only once. When you want your old version back, go to its folder and run `npm run deploy` there.
>
> If you want both at the same time, choose another name in `cloudflare.config.ts`, and change `voice-board` in the pattern in `scripts/deploy.mjs` to the same name. The file `.site` is shared, so `npm run address` and `npm run report` always use the version that you deployed last.

The first line opens a Cloudflare page in your browser, where you allow your computer to deploy to your account. You need it only once. Run this:

```sh
npx cf auth login
npm run deploy
```

At the end you see your full address. The key is in it, so don't share it and don't put it in a screenshot. `npm run address` prints it again.

Wait a minute, because the old version can still be running. Then check both sides of the door. Run this:

```sh
curl -i "$(npm run -s address)-wrong"
```

You should see `404` in the first line of the answer.

## Part 9: Compare, and break it on purpose

You typed the whole step. Compare your code with ours. Run this:

```sh
git diff --no-index ../step-01-voice-and-blackboard/src src
git diff --no-index ../step-01-voice-and-blackboard/test test
git diff --no-index ../step-01-voice-and-blackboard/scripts scripts
```

If you see nothing, your code is the same as ours. If you see lines, look at each one. Is it a mistake, or did you choose something better?

Passing tests only help if they can also fail. Break your code in these three ways, one at a time. Run `npm test` after each one, read which test fails, and then undo the change:

1. In `src/lessons.ts`, make `show` impatient: change `await this.untilDrawn(live, step)` to `true`.
2. In `src/tools.ts`, give `draw_step` a screen: change `server.registerTool("draw_step", {` to `registerAppTool(server, "draw_step", {`, and add `_meta: { ui: { resourceUri: BOARD_URI } },` below its `annotations` line.
3. In `lesson/boards.json`, write `3 + 2 = 6`.

## Part 10: Teach a lesson by voice

Tests can't tell you whether the lesson feels right. Only a real lesson can.

1. Open [Connectors](https://claude.ai/customize/connectors) in Claude and add a custom connector. Paste your address, and leave the sign-in fields empty. If you did this before with the same address, skip this step.
2. Start a new chat, and turn the connector on from **+ > Connectors**.
3. Keep voice mode off. Type `Teach me math.` and wait until the board opens.
4. Turn on voice mode and say "Start teaching."
5. Answer aloud. Give one wrong answer too, and see what Claude draws.

Then read the log. Run this:

```sh
npm run report
```

It lists every step, and how long the board took to draw it.

### If something goes wrong

| What you see | What to check |
| --- | --- |
| Claude teaches, but no board opens | You probably started by voice. Turn voice mode off, start a new chat, and type the first message. |
| Claude answers without using your tools | Is the connector turned on in this chat? |
| The board says "Connecting to the lesson" and stays like that | Look at the first line of the answer in `start_lesson`. It must begin with `lesson_id: `. |
| The board says "This lesson has ended" | The server doesn't know the lesson. Start a new one. |
| `npm run deploy` can't find your address | Did you change the Worker's name? Then change the pattern in `scripts/deploy.mjs` too. |
| Your change doesn't appear in Claude | Wait a minute after the deploy, and start a new chat. |

## What you learned

- An MCP tool is a function with a description, and the description decides when Claude uses it.
- Only one tool opens the screen. The others store something, and the open screen fetches it.
- A Durable Object is one place where two callers can meet, even when many copies of your Worker are running.
- A tool can wait until something has really happened, and its answer can tell Claude what to do next.

There is one thing in this step that a good teacher would not do: the example stays on the board while the learner answers. Watch for it in your lesson. You will change that in the [tutorial of step 02](../step-02-teach-then-ask/tutorial.md).
