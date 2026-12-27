# Step 01: Voice and blackboard

Claude teaches one short lesson aloud, and draws each idea on a blackboard while it speaks. This folder has the complete code, the [prompts to build it yourself](#build-it-yourself) with Claude Code, and a [tutorial to code it by hand](tutorial.md).

## Why this step matters

A tutor that only talks is hard to follow, and one that only draws is silent. This step answers the first question of the whole project: **can Claude's voice and a blackboard work together?** We use Claude's own voice mode, so there is no speech service to pay for.

The lesson is basic maths: adding, taking away, multiplying and sharing, with dots you can count. Everybody knows the topic, so you can watch how the voice and the board work together. Lessons from the book come in a later step.

## Learn first

- [17.1 How does an AI app ask a connector for help?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/mcp-in-one-picture/) Your blackboard is a connector, and this page shows how Claude talks to it.
- [20.3 How does a tool get a screen?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-an-mcp-app-works/) The blackboard is such a screen.
- [17.4 What if a different copy answers the next call?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/stateless-servers/) Why the lesson can't live in the server's memory alone.

## How it works

1. You type "Teach me math". Claude calls `start_lesson`. The board opens with the first drawing on it, and Claude gets the whole lesson.
2. Claude explains the drawing aloud and asks you a question.
3. You answer. Claude calls `show_board` with the number of the next prepared drawing, or `draw_step` to draw something new, such as a new sum for you to try.
4. The open board asks the server every second whether there is something new. It draws the step and confirms.
5. The confirmation goes back to Claude, which now knows that you can see the drawing, and explains it.

Four ideas make this work:

- **One tool opens the screen, the others only send to it.** Claude opens a new copy of an app each time it calls a tool that has a screen. So only `start_lesson` has one.
- **The board asks; the server never pushes.** The board can only reach the server through Claude, so it asks for new steps with a tool of its own, `board_poll`. Claude is not offered that tool.
- **Prepared drawings are faster.** Claude sends only a number. To draw something new, it first has to write the whole drawing, and you wait while it does.
- **The description starts the lesson.** Claude reads each tool's description to decide when to use it. The one on `start_lesson` says when a learner wants maths, so nobody has to remember a special sentence.

## Run it

```sh
cd step-01-voice-and-blackboard
npm install
npm test
npx cf auth login
npm run deploy
```

`npm test` checks the types, then runs everything in a copy of Cloudflare on your computer. `npx cf auth login` opens a Cloudflare page, where you allow your computer to deploy to your account. `npm run deploy` ends by printing your address. Wait a minute after each deploy before you start a lesson, because the old version can still be running.

Then add it to Claude:

1. Open [Connectors](https://claude.ai/customize/connectors) and add a custom connector.
2. Paste the address. Leave the sign-in fields empty.
3. Start a new chat, and turn the connector on from **+ > Connectors**.

There is no sign-in yet. The long random key at the end of the address is the only lock, so don't share the address.

## Try it

1. With voice mode off, type `Teach me math.` Wait until the board opens.
2. Turn on voice mode and say "Start teaching."
3. Answer aloud, through to the last board, "2 boxes of 6 eggs".

Type the first message. When we started by voice, Claude taught the lesson but never opened the board.

Then run `npm run report`. It lists each step and how long the board took to draw it.

## Read the code

Read the files in this order:

| File | What to look for |
| --- | --- |
| `src/tools.ts` | The MCP server and its tools. Find the one with a `resourceUri`, and the two with `visibility: ["app"]`. |
| `lesson/boards.json` | The six prepared drawings. |
| `src/board.html` | The blackboard. Find `keepPolling`, which asks for new steps, and `show`, which draws one. |
| `src/lessons.ts` | The memory. One Durable Object holds the lessons. Find `show`, which waits, and `poll`, which ends the wait. |
| `src/index.ts` | The front door, which checks the key in the address. |
| `src/board.ts` | Puts the MCP Apps client inside the board. |
| `lesson/lesson.md` | What Claude teaches from. |
| `cloudflare.config.ts` | What Cloudflare needs to know: the app's name, its secret and its Durable Object. |
| `test/server.test.ts` | What must stay true when you change something. |
| `scripts/` | Small helpers for the commands above. |

The tools are the same as in the [MCP bootcamp](https://github.com/panaversity/learn-mcp): TypeScript, Cloudflare Workers with the `cf` command, Cloudflare's `createMcpHandler`, and version 2 of the MCP library.

## Change something

Make one change at a time. Run `npm test`, then `npm run deploy`, and start a new chat in Claude.

1. **Change a drawing.** Edit the labels of a board in `lesson/boards.json`.
2. **Add a drawing.** Add a seventh board. Claude finds it by itself, because the server lists the boards when a lesson starts.
3. **Change the teacher.** Edit `TEACHING_RULES` in `src/tools.ts`, for example to teach in your own language.
4. **Teach your own lesson.** Replace `lesson/lesson.md` and `lesson/boards.json` with a topic you know well. One test looks for words from our lesson, so change that test too. Change the description of `start_lesson` too, so that Claude knows when to start it.

## Build it yourself

There are two ways. Use the prompts below to practise building with Claude Code. Follow the [tutorial](tutorial.md) when you want to type the code by hand and understand every line.

Now build the same thing with Claude Code. Make a new folder beside the steps, `my-step-01`, and start Claude Code there. Git ignores folders whose names start with `my-`, so your work stays yours. Don't let Claude read our code, or it will copy it.

Give it one prompt at a time. After each one, read what changed, run the check, and only then go on.

**1. Open a board.**

```text
Build a small MCP server in TypeScript in this empty folder. Start with npx cf init, so that it runs on Cloudflare Workers with cloudflare.config.ts, and add a typecheck script. Use createMcpHandler from agents/mcp/server, version 2 of the MCP library (@modelcontextprotocol/server, never @modelcontextprotocol/sdk), and version 2 of @modelcontextprotocol/ext-apps. Build a new server for every request. Use few files, and no framework for the page. Give it one tool, start_lesson, that opens an MCP App: a dark green blackboard with a title and room for a drawing. The app runs in a sandbox that blocks other websites, so put the ext-apps client inside the page: import its app-with-deps file as text with ?raw, and turn its last export line into a global. Show me your plan first. When you finish, explain each file to me.
```

*Check:* `npx cf dev` starts without an error, and Claude can explain what `resourceUri` does.

**2. Draw on the board that is already open.**

```text
Add a tool, draw_step, that draws on the board that is already open. Claude opens a new copy of an app for every call to a tool that has a screen, so draw_step must have none. start_lesson returns a lesson_id, and draw_step takes it. Store the step on the server, and let the open board fetch new steps every second with a tool that only the app can see. A step has a title, up to three blocks (text, bullets, boxes joined by arrows, code, table, dots), an optional highlight (the text of one box or bullet to show in yellow) and an optional question. Dots are for counting: they come in groups, with an optional sign between the groups, a number of dots to cross out, and the sum written under them. A new step replaces the drawing, unless it asks to be added to it. Keep the lessons in one Durable Object, so that Claude's calls and the board's calls meet in the same place and a lesson survives a restart.
```

*Check:* ask Claude why the lesson can't live in a normal variable of the Worker.

**3. Tell the teacher what the learner sees.**

```text
Make draw_step wait until the board says the step is drawn, for 4 seconds at most. Then tell Claude one of three things: the step is on the board, the step is drawn but the board is out of the learner's view (scrolled away or in a hidden tab), or the board has not answered. A board that never opened also counts as one that has not answered. In the last two cases, tell Claude what to do instead of pointing at the board. Write tests for all three cases that run in a local copy of Cloudflare. The MCP handler refuses requests without a Host header, so set one in the tests.
```

*Check:* the tests pass, and one of them fails when you remove the wait.

**4. Give it a lesson and make it quick.**

```text
Add a lesson. Put the text in lesson/lesson.md and six prepared drawings in lesson/boards.json. If lesson.md is not there yet, ask me for it, then plan the six drawings so that they cover it in order. start_lesson returns the whole lesson and puts the first drawing on the board at once, so that Claude can start speaking without another call. It must not wait for the board, because the board opens only after it returns. Write the description of start_lesson so that Claude starts the lesson when the learner only says what they want to learn, such as 'teach me math'. Add show_board, which shows a prepared drawing by its number. Then write the teaching rules for a teacher who speaks aloud: draw first, explain in two to four short sentences, ask one question, and wait for the answer. Send the rules both as the server's instructions and in the result of start_lesson. Teach in English unless the learner asks for another language.
```

Use our `lesson/lesson.md`, or better, a simple topic that you know well.

*Check:* read the rules aloud. Would a good teacher follow them?

**5. Put it online.**

```text
Get this ready for Cloudflare. There is no sign-in yet, so put a long random key in the address, keep it in a file that Git ignores, and answer 404 to every address without the right key. Never write the key or the full address in a log. Record what happens in each lesson, and add a report command that shows how long each step took to appear. Keep the website part of my address in an ignored file too, because every developer has a different one. Then give me the commands to deploy, and tell me what I have to do by hand.
```

Before you deploy, check that your app has a different name from ours, `voice-board`. Otherwise it takes the place of our version on your account.

*Check:* the address works in Claude, and the same address with a wrong key answers 404.

**6. Compare.**

```text
Now compare this folder with ../step-01-voice-and-blackboard. List the three most important differences in design, not in style. For each one, say which version you would keep, and why.
```

## What is still missing

- Anyone who has the address can use it, because there is no sign-in.
- The tutor forgets you when the lesson ends.
- It knows only this one lesson.
- The board opens only when you start by typing, not by voice.
- Lessons and their logs are deleted after 30 days, when a new lesson starts.

The next steps fix these one by one.
