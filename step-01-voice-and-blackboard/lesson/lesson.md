# Book lesson: 17.1 How does an AI app ask a connector for help?

Source: https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/mcp-in-one-picture/

**In everyday life.** A hotel guest wants dinner, a taxi and theater tickets. The guest does not call three businesses. The guest asks the concierge, and the concierge calls each one. In this chapter, Ana is the guest, her AI app is the concierge, and each connector is one of the businesses.

**What you will learn.** How an AI app asks a connector for help, step by step, and what travels between them. You watch it happen in Lab 17, Task 1.

**Why it matters.** Every later idea in this chapter, from tool descriptions to locked doors, acts on one of these steps.

**One request, start to finish.** Ana types into her AI app: "Is INV-8303 over its purchase order?" The model inside the app cannot open Brightline's files. But someone has added Brightline's connector to the app's settings, by its web address. So four things happen:

1. **The app asks the connector what it can do.** The connector answers with a short list of **tools**, the jobs it can do. Each tool has a name and a sentence or two about it, such as `get_purchase_order`: "Find the purchase order (PO) for an invoice ... and compare the amounts." The app usually asks once, when it starts, and keeps the list.
2. **The model reads the list and picks a tool.** It chooses `get_purchase_order`, with the input `INV-8303`. The model cannot send anything itself. It writes down which tool and which input, and the app does the sending.
3. **The app sends that call to the connector.** The connector reads Brightline's files and replies: PO-7003 is $12,000.00, INV-8303 is $12,900.00, so the invoice is $900.00 over.
4. **The model uses the reply to answer Ana.**

That is MCP. Concepts 17.2 to 17.4 look closer at these steps, and the rest of the chapter builds and protects the connector.

### Where did MCP come from?

MCP began in the summer of 2024 as an idea from David Soria Parra, who built it with Justin Spahr-Summers. Anthropic, the company behind Claude, made it public in November 2024 as an open standard: anyone may read the rules, use them and suggest changes. Since December 2025, MCP has belonged to the Agentic AI Foundation, part of the Linux Foundation, a non-profit group that looks after shared software. So no single AI vendor controls it. By November 2026, more than 2,500 people had helped to build it, and its code libraries had been downloaded more than 5 billion times (MCP blog, November 2026). That is why one connector works in Claude, in ChatGPT and in many other AI apps.

### What does MCP call each part?

MCP gives each part a name. You will see these names in settings and error messages:

- The AI app is the **host**. It decides what the model sees, and which calls may run.
- Brightline's connector is an **MCP server**. A server is a program that waits for requests and answers them.
- Inside the app, one small piece handles each connector. MCP calls it a **client**. You rarely need the word. It matters only when an app's settings or errors list one connection per connector.

MCP has a few other features, such as files a server offers for reading. This chapter uses only tools.

### How do the messages travel?

Steps 2 and 4 are between the AI app and its model. MCP is not involved in them. Steps 1 and 3 are ordinary web requests. Web requests follow rules called **HTTP**. Each request and reply carries a few labeled lines, called **headers**, like the fields on an envelope, before its contents. Each reply also carries a **status code**, such as 200 for OK.

A `POST` is the kind of request a browser sends when you submit a form, and steps 1 and 3 are each a `POST`. (If you have called a web API, this will look familiar.) The contents of each request and reply are written in **JSON**, a standard text layout of labels and values.

### Where do the messages go?

Every message goes to one web address that ends in `/mcp`, such as `https://ap.example.com/mcp` once the connector is online. In the lab, the address is on your own computer: `http://127.0.0.1:8717/mcp`. `127.0.0.1` means "this computer", and `8717` is the numbered door, the **port**, the connector waits at. An address that starts with `https` scrambles each message on its way, so nobody in between can read it. The lab address uses plain `http`, because the message never leaves your computer.

### What does one message look like?

Step 3, trimmed to its essentials, is this message:

```json
{"method": "tools/call",
 "params": {"name": "get_purchase_order",
            "arguments": {"invoice_number": "INV-8303"}}}
```

And the connector's reply, also trimmed:

```json
{"result": {"content": [{"type": "text",
  "text": "{\"po_number\":\"PO-7003\",\"match\":\"over_po\",\"difference_cents\":90000, ...}"}]}}
```

The reply has two layers. The outer one is for the AI app. The inner one, packed into a single piece of text, is the answer the model reads. The backslashes just mark quotation marks inside that text. You can skip the code and follow the prose. Amounts travel in whole cents, so `90000` means $900.00. Amounts with decimals, such as 0.10, can round wrongly inside a program. Whole cents cannot.

Step 1 uses a message called `tools/list`. Before step 1, the app usually sends one more message, called `server/discover`, asking which revisions and features the connector supports. The connector does not need to remember that exchange, because every later message names its revision again. Step 3 uses `tools/call`. Every message carries everything the server needs, so the server does not need to remember the last one (17.4). Field guide F8 has the full messages. It starts with "HTTP in one minute", which explains web requests from zero.

### Does every connector have a web address?

No. Some connectors work another way. The AI app starts them itself, as a program on your computer, and talks to them without any web address. This chapter builds the web kind. It has a web address, even while it runs on your own computer in the lab, and that lets many AI apps and many people reach it.

### What if the app and the connector use different revisions?

Every message also says which revision of MCP it uses. The trimmed samples above leave that out. If the AI app uses a revision the connector does not support, the connector answers with the revisions it does support, instead of failing in a confusing way. MCP also has optional extensions, such as screens inside the chat. Both sides must say they support one before it is used (Chapter 20).

**At work.** Brightline's connector is one server, at one address, with four tools: find a vendor, list open invoices, match an invoice to its purchase order, and search the AP policies. Any AI app that speaks MCP can use it.

**The operating rule:** a web connector is one server at one address. The AI app asks what it can do, the model picks a tool, the app sends the call, and the server answers. Any app that speaks MCP can use it.

**Do this now.** Think of one question you would ask an AI app about your own work. Write its four steps: what the app asks the connector, which tool the model picks and with which input, what the connector replies, and what the model tells you.

# Bootcamp step: Step 01: Hello World: A Minimal Remote MCP Server on Cloudflare

Source: https://github.com/panaversity/learn-mcp/tree/main/step-01-hello-world

### Why this step matters

Everything else in this bootcamp builds on a server that is reachable over the internet. Before adding auth, databases or UI, we want the full loop working end to end: write a tool, deploy it, connect a client, and watch the model call it.

### What you will build

A server with a `greet` tool and a second `get_time` tool (so you see the model choose between tools), deployed to `*.workers.dev` as a Worker named `learn-mcp-step-01`.

### Key concepts

- **Hosts, clients and servers**: Claude or ChatGPT is the host. It runs an MCP client that connects to our server.
- **Transports**: Remote servers speak Streamable HTTP. Local servers usually use stdio.
- **Tools**: Functions the model can call, each described by a name, a description and a JSON Schema for its inputs.
- **Capabilities on every request**: Since the 2026-07-28 spec there is no handshake when a client connects. Each request carries the protocol version and the client's capabilities in its `_meta`, and a client can ask the server what it supports with `server/discover`. New features, such as MCP Apps, Skills, Tasks and Events, arrive as optional *extensions* that both sides must declare.
- **A stateless server**: We serve `/mcp` with Cloudflare's `createMcpHandler` and MCP SDK v2. Two things have different lifetimes here. The handler is created once, when the Worker starts. For every request, the handler calls your factory function, which builds a fresh MCP server, registers the tools and answers that one request. The MCP spec (2026-07-28) removed protocol sessions and the `Mcp-Session-Id` header altogether, so no session is kept and any copy of the Worker can answer any request, just like an ordinary web service behind a load balancer. Anything that must last between calls goes in a store (KV, D1, Neon or a Durable Object), never in memory. Some of Cloudflare's examples build the handler inside `fetch`; that works too, but we build it once because it holds no request data.
