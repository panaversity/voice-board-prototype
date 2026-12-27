# Voice and blackboard: build an AI tutor in baby steps

Build a teacher that talks and draws. Claude is the teacher and the voice. You build its blackboard: an MCP App that opens inside Claude and stays in step with what Claude says.

This repository does two jobs. It is where we prototype Zia Tutor AI, the tutor for [The AI Agent Factory](https://agentfactory.panaversity.org/). It is also a course: you follow the same code, one small step at a time.

## The first prompt

The whole project started with one message to Claude. Here it is, word for word:

> using ksor we built the book the ai agent factory for both humans and agents, agents store the book in neon pgvector and retrive the content to teach. The product is called the Zia Tutor AI. This was before we built the bootcamps, now we want to use the bootcamps with the book to teach. The idea is that Zia Tutor AI will be MCP App running on claude.ai where voice and interaction will be the primary tools to teach. where interactions will be a digital blackboard with the teachers (AI) voice in sync and explaining everything. The learner will also be logged in to github so that we can store the sessions in the cloud. The Zia Tutor AI will teach in a personalized and interactive way. We will store learners personalized data in neon. we will use better auth for autentication. what should be the architecture, define it in a claude doc.
>
> *Zia Khan, 27 December 2026*

It is not polished, and it did not have to be. It says what exists, what we want, which tools to use, and what to deliver first: an architecture, not code. Claude's first answer used a paid voice service. Zia said no, because it would cost too much, and decided that Claude is both the brain and the voice. Step 01 tests that decision.

## How the steps work

- Each step is one folder with three things in it: **the complete, running code**, **the prompts to build it yourself** with Claude Code, and **a tutorial**, `tutorial.md`, to code it by hand.
- You can run any step without finishing the ones before it.
- Each step starts as a copy of the step before, and adds one new idea.
- Each step's README tells you what is new, how to run it, how to read the code, and how to build it.

Work through a step in this order:

1. **Run it.** Deploy our code and use it in Claude, so that you know what you are building.
2. **Read it.** Follow the reading order in the step's README.
3. **Build it**, in a folder of your own. Give Claude Code the step's prompts, one at a time, to practise building with AI. Or follow `tutorial.md` and type the code yourself, to understand every line.
4. **Compare.** Your code will not be the same as ours. Find the differences, and decide which version is better and why.

To see exactly what a step added, compare it with the step before, for example with `git diff --no-index` and the two folder names.

## The steps

| Step | What it adds |
| --- | --- |
| [01: Voice and blackboard](step-01-voice-and-blackboard/) | Claude teaches one lesson aloud and draws on a blackboard, from an address on Cloudflare |
| [02: Teach, then ask](step-02-teach-then-ask/) | Every short part of the lesson has its own board. When Claude asks, only the question is there |

More steps will follow. We plan sign-in with GitHub, a record of what each learner knows, and lessons taken from the whole book and its bootcamps.

## What you need

- Node.js 24 or later
- A Cloudflare account. The free plan is enough.
- Claude on a computer, with voice mode. Phones come later.
- [Claude Code](https://claude.com/claude-code), to build a step yourself
- Basic TypeScript. If MCP is new to you, start with step 01 of the [MCP bootcamp](https://github.com/panaversity/learn-mcp/tree/main/step-01-hello-world).

## Your address stays the same

All steps use the same app name on Cloudflare, `voice-board`. When you deploy a later step, it takes the place of the earlier one at the same address, so you add the connector to Claude only once.

Two small files beside the step folders make this work, and Git ignores both. `.dev.vars` holds the secret key in your address, and `.site` holds the website part. Don't share either of them, or the full address.
