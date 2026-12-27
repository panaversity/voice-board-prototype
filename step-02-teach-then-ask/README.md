# Step 02: Teach, then ask

In step 01, one board held a whole idea and its question. Now the lesson is cut into short parts, and every part has its own board. Claude shows a board, says one or two sentences, and goes on to the next board. When Claude asks a question, only the question is on the board.

This folder has the complete code, the [prompts to build it yourself](#build-it-yourself) from step 01 with Claude Code, and a [tutorial to code it by hand](tutorial.md).

## Why this step matters

A good teacher wipes the board before a question. If the example stays up, the learner copies from it, or reads it while the teacher is asking. This idea came from trying step 01 with a real lesson. Here is the prompt that started this step, word for word:

> try to show on the board what is taught and clean the board as soon it asks a question and only the question should be on the board not the previous things
>
> *Zia Khan, 28 December 2026*

## What is new

- **The board teaches or asks, never both.** A board holds one short part of the lesson, or only a question in large letters.
- **Short parts.** Each part has its own board and a `say` of 18 words or fewer. If the timing is a little wrong, it is wrong for a moment, not for a whole explanation.
- **Claude gets the words of one part at a time.** The words come back only when the board is up, so Claude can't talk about a drawing that isn't there yet.
- **The server waits for the voice.** Claude writes much faster than its voice speaks, and calls for the next board early. The server counts the words of the last part, at about 3 words in a second, and holds the next board until they should be over.
- **The tool's answer says what to do next**: the words to say, and the number of the next board. The rules at the start of a lesson are easy to forget in a long conversation.
- **The board opens with a welcome.** The first drawing now waits until the learner has turned on voice mode and says "Start teaching."
- **A new tool, `ask_question`**, for a question without a drawing before it, such as extra practice.

There is one exception. After a wrong answer, Claude draws the sum as dots, and they stay on the board while the learner counts them.

## What went wrong first

We needed three versions. In the first, Claude called `show_board` twice for each idea: once to teach, and once to ask. The tests passed. Then we tried it by voice, and the learner wrote, word for word:

> the issue is that it waits and doesnot go directly to the question i have to say something then it moves to the question otherwise it waits

The log showed a second problem. Once, Claude called for the question 1.4 seconds after the drawing appeared, so the drawing was gone before anybody could look at it.

In the second version, the board changed to the question by itself, after a time that came from the number of words. But one guess for a long explanation is never exact:

> now the issue is that when ask question the previous screen is still on screen and the question appears on the screen a little later

We made the time shorter, and it still came late. Then the learner found the better design:

> even now it comes late, you should break the conversation in parts and even part has its own board

That is this version. **When you can't measure something long, cut it into short pieces.**

## Run it

```sh
cd step-02-teach-then-ask
npm install
npm test
npm run deploy
```

If you have not deployed step 01, sign in first with `npx cf auth login`. This step takes the place of step 01 at the same address, so you don't have to add the connector again. Wait a minute after the deploy before you start a lesson.

## Try it

1. Start a new chat with voice mode off, and type `Teach me math.` Wait until the board opens.
2. Turn on voice mode and say "Start teaching."
3. Don't say anything while Claude explains. The board should change for every part, and when Claude asks, only the question should be there.
4. Give one wrong answer, and see what Claude draws.

`npm run report` lists each board, how long it took to appear, and how long it waited for Claude's voice.

## Read the code

Compare the two steps. From the folder that holds them, run:

```sh
git diff --no-index step-01-voice-and-blackboard step-02-teach-then-ask
```

Read the changes in this order:

| File | What to look for |
| --- | --- |
| `lesson/boards.json` | Each board is one short part with its `say`, or only a question. |
| `src/tools.ts` | `nextAction` gives Claude the words of one part, and says which board comes next. `speakingSeconds` turns words into seconds. |
| `src/lessons.ts` | `show` first waits until `voiceBusyUntil`. |
| `src/board.html` | `showQuestion` hides the title and the drawing. |
| `test/server.test.ts` | The new tests, near the end. |

## Change something

1. **Find the right speed.** Have a lesson. If a board changes before Claude has finished the last part, lower the 3 in `speakingSeconds`. If Claude is silent before each new part, raise it.
2. **Add an idea.** Write two short parts and a question at the end of `lesson/boards.json`. Then run `npm test`.
3. **Cut it smaller.** Split one part into two boards. Is the lesson easier to follow, or too busy?

## Build it yourself

There are two ways. Use the prompts below to practise building with Claude Code. Follow the [tutorial](tutorial.md) when you want to type the changes by hand and understand every line.

Copy your own step 01 to a new folder, `my-step-02`, and start Claude Code there. If you skipped step 01, copy our `step-01-voice-and-blackboard`. Give Claude one prompt at a time.

**1. Let a question stand alone.**

```text
Read this project first. On the board, the drawing and the question are shown together. Change it so that a board teaches or asks, never both. A question hides the title and the drawing, and is shown large, with its answers to tap. The learner can still go back with Previous. Add a tool, ask_question, for a question of Claude's own.
```

*Check:* tap Previous after a question. Is the last drawing still there?

**2. Cut the lesson into parts.**

```text
Cut every idea in lesson/boards.json into two or three short parts, and then a question. Each part is a board of its own, with one drawing and a field, say: the words for the teacher, 18 words or fewer. Everything the words explain must be on that drawing. When Claude shows a board, give it the words of that part only, and tell it to say them and then call for the next board in the same turn. After a question, it stops and waits for the answer. Add tests for these rules.
```

*Check:* read the parts aloud, one after the other. Do they sound like one teacher?

**3. Wait for the voice.**

```text
Claude writes much faster than its voice speaks, so it calls for the next board while the voice is still busy. Let the server hold the next board until the words of the last part should be over, at 3 words in a second plus 1 second to start. After a question there is nothing to wait for. Let draw_step take the words too, for when another board follows. Log how long each board was held, and show it in the report. After a wrong answer, Claude draws the sum as dots without the answer, and waits while the learner counts. Let the board open with a welcome that says how to turn on voice mode.
```

*Check:* deploy it and have a whole lesson by voice. Say nothing except your answers. Does the lesson ever stop and wait for you?

**4. Compare.**

```text
Now compare this folder with ../step-02-teach-then-ask. List the three most important differences in design, not in style. For each one, say which version you would keep, and why.
```

## What is still missing

- The server guesses how long each part takes. It can't hear Claude's voice.
- The board opens only when you start by typing, not by voice.
- Anyone who has the address can use it, because there is no sign-in.
- The tutor forgets you when the lesson ends.
- It knows only this one lesson.
