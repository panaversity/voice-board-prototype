# Step 02: Teach, then ask

In step 01, the drawing and the question were on the board together. Now the board does one thing at a time. First it shows what Claude is teaching. When Claude asks a question, the board is wiped, and only the question is there.

This folder has the complete code, and the [prompts to build it yourself](#build-it-yourself) from step 01.

## Why this step matters

A good teacher wipes the board before a question. If the example stays up, the learner copies from it, or reads it while the teacher is asking. This idea came from trying step 01 with a real lesson. Here is the prompt that started this step, word for word:

> try to show on the board what is taught and clean the board as soon it asks a question and only the question should be on the board not the previous things
>
> *Zia Khan, 28 December 2026*

## What is new

- **A board teaches or asks, never both.** The six prepared boards became twelve: six that teach, each followed by its question.
- **A new tool, `ask_question`.** Claude uses it for a question of its own, for example in extra practice. `draw_step` can no longer ask.
- **The tool's answer says what to do next.** After a drawing, Claude reads "Now explain it aloud. Then show a question board before you ask anything." After a question, it reads "Ask it aloud, then stop and wait for the answer."

The last one matters most. The teaching rules at the start of a lesson are easy to forget in a long conversation. The answer of a tool arrives at the moment when Claude needs it.

There is one exception. After a wrong answer, Claude draws the sum as dots, and they stay on the board while the learner counts them.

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
3. Watch the board when Claude asks. The drawing should go away, and only the question should be there.
4. Give one wrong answer, and see what Claude draws.

`npm run report` lists each board, and how long it took to appear.

## Read the code

Compare the two steps. From the folder that holds them, run:

```sh
git diff --no-index step-01-voice-and-blackboard step-02-teach-then-ask
```

Read the changes in this order:

| File | What to look for |
| --- | --- |
| `lesson/boards.json` | Each teaching board has `blocks`. Each question board has a `question` and no blocks. |
| `src/tools.ts` | The new tool, the new teaching rules, and `tellClaude`, which says what to do next. |
| `src/board.html` | `showQuestion` hides the title and the drawing. The question is now large. |
| `test/server.test.ts` | Two new tests: every teaching board has its question, and a question stands alone. |

## Change something

1. **Write a new pair.** Add a teaching board and its question at the end of `lesson/boards.json`. Then run `npm test`.
2. **Break the rule.** Give a teaching board a question too, and see which test fails.
3. **Try without the reminder.** Remove the "next" sentences from `tellClaude`, deploy, and have a long lesson. Does Claude still wipe the board every time?

## Build it yourself

Copy your own step 01 to a new folder, `my-step-02`, and start Claude Code there. If you skipped step 01, copy our `step-01-voice-and-blackboard`. Give Claude one prompt at a time.

**1. Let a question stand alone.**

```text
Read this project first. On the board, the drawing and the question are shown together. Change it so that a board teaches or asks, never both. When a step has a question, the board hides the title and the drawing, and shows only the question, large, with its answers to tap. Take the question out of draw_step, and add a tool, ask_question, that wipes the board and shows a new question. Add a test that a question is sent without any drawing.
```

*Check:* `npm test` passes, and you can explain why `ask_question` must not have a screen of its own.

**2. Split the lesson.**

```text
Split each prepared board in lesson/boards.json into two: one that teaches, and one that only asks. show_board shows both kinds by their number. In the list that start_lesson gives to Claude, mark each board with Teach or Ask. Everything the lesson explains should be on a teaching board, so add what is missing. Add a test that every teaching board is followed by its question.
```

*Check:* read the boards in order. Could a learner follow the lesson with the sound off?

**3. Remind the teacher at the right moment.**

```text
Change the teaching rules: show the teaching board, explain it aloud, show the question board, ask aloud, and wait. After a wrong answer, draw the sum as dots without the answer, and leave them up while the learner counts. Claude can forget rules in a long conversation, so also put the next action in the answer of each tool: after a drawing, explain it, then show a question board before asking; after a question, ask it aloud, then stop and wait.
```

*Check:* deploy it and have a whole lesson by voice. Count how many times the drawing was still there when Claude asked.

**4. Compare.**

```text
Now compare this folder with ../step-02-teach-then-ask. List the three most important differences in design, not in style. For each one, say which version you would keep, and why.
```

## What is still missing

- The board opens only when you start by typing, not by voice.
- Anyone who has the address can use it, because there is no sign-in.
- The tutor forgets you when the lesson ends.
- It knows only this one lesson.
