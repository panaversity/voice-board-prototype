# Step 02: Teach, then ask

In step 01, the drawing and the question were on the board together. Now the board does one thing at a time. First it shows what Claude is teaching. When Claude asks a question, the board wipes itself, and only the question is there. The learner doesn't have to do anything in between.

This folder has the complete code, and the [prompts to build it yourself](#build-it-yourself) from step 01.

## Why this step matters

A good teacher wipes the board before a question. If the example stays up, the learner copies from it, or reads it while the teacher is asking. This idea came from trying step 01 with a real lesson. Here is the prompt that started this step, word for word:

> try to show on the board what is taught and clean the board as soon it asks a question and only the question should be on the board not the previous things
>
> *Zia Khan, 28 December 2026*

## What is new

- **The board teaches or asks, never both.** First the drawing, and then only the question, in large letters.
- **The board changes by itself.** One call brings the drawing and its question. The board shows the drawing, waits while Claude explains it, and then shows the question.
- **The lesson says how long to wait.** Each prepared board has a `say`: the words for the teacher. The server counts them, at about 3 words in a second, and tells the board how many seconds the drawing stays up.
- **The tool's answer says what to do next.** The rules at the start of a lesson are easy to forget in a long conversation. The answer of a tool arrives at the moment when Claude needs it.
- **The board opens with a welcome.** The first drawing now waits until the learner has turned on voice mode and says "Start teaching."
- **A new tool, `ask_question`**, for a question without a drawing before it, such as extra practice.

There is one exception. After a wrong answer, Claude draws the sum as dots, and they stay on the board while the learner counts them.

## What went wrong first

Our first version had a separate board for each question, and Claude called `show_board` twice: once to teach, and once to ask. The tests passed. Then we tried it by voice, and the learner wrote, word for word:

> the issue is that it waits and doesnot go directly to the question i have to say something then it moves to the question otherwise it waits

The log showed a second problem. On the first board, Claude called for the question 1.4 seconds after the drawing appeared, so the drawing was gone before anybody could look at it. Claude writes much faster than its voice speaks. It can't know when the voice has finished, so it is either too early or it waits for you.

So we stopped asking Claude to change the board in the middle of its speech, and gave that job to the board. **Give each job to the part that can do it well.**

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
3. Don't say anything while Claude explains. The drawing should go away by itself at about the time when Claude asks, and only the question should be there.
4. Give one wrong answer, and see what Claude draws.

`npm run report` lists each board, how long it took to appear, and how long the drawing stayed before the question.

## Read the code

Compare the two steps. From the folder that holds them, run:

```sh
git diff --no-index step-01-voice-and-blackboard step-02-teach-then-ask
```

Read the changes in this order:

| File | What to look for |
| --- | --- |
| `lesson/boards.json` | Each board has a new line, `say`. |
| `src/tools.ts` | `speakingSeconds` turns words into seconds. `explainThenAsk` tells Claude to speak once, without another call. |
| `src/board.html` | `add` splits a step into a drawing and its question, and starts the clock. `askNow` puts the question up. |
| `src/lessons.ts` | `note` now also logs `question_shown`. |
| `test/server.test.ts` | The new tests, near the end. |

## Change something

1. **Find the right speed.** Have a lesson, and run `npm run report`. If the question comes before Claude has finished, lower the first 3 in `speakingSeconds`. If it comes too late, raise it. We started with 2.5 words in a second and 5 seconds to start, and the question came a little after Claude had asked it.
2. **Add a board.** Write a new one at the end of `lesson/boards.json`, with its `say` and its question. Then run `npm test`.
3. **Give the learner control.** Add a button that shows the question at once, for a learner who is ready early.

## Build it yourself

Copy your own step 01 to a new folder, `my-step-02`, and start Claude Code there. If you skipped step 01, copy our `step-01-voice-and-blackboard`. Give Claude one prompt at a time.

**1. Let a question stand alone.**

```text
Read this project first. On the board, the drawing and the question are shown together. Change it so that the board teaches or asks, never both. When a step has a drawing and a question, the board first shows only the drawing. After a number of seconds that comes with the step, it wipes itself and shows only the question, large, with its answers to tap. The learner can still go back to the drawing with Previous. If a new step arrives earlier, the board shows the new step at once. Add a tool, ask_question, for a question without a drawing. Log when the question appears, and show in the report how long each drawing stayed.
```

*Check:* ask Claude why the clock runs in the board and not on the server.

**2. Give the teacher words, and the board a clock.**

```text
Add a field, say, to each prepared board in lesson/boards.json: what a teacher would say about the drawing, in 25 to 45 words. Everything it explains must be on the drawing, so add what is missing. When Claude shows a prepared board, work out the seconds from the number of words, at 3 words in a second plus 3 seconds to start. Send the seconds to the board and the words to Claude. For draw_step, let Claude send the seconds.
```

*Check:* read each `say` aloud with a stopwatch. Is the time right?

**3. Remind the teacher at the right moment.**

```text
Change the teaching rules. In voice mode, Claude can't change the board while it speaks, so it must always call the tool first and then speak once: respond to the last answer, explain the drawing, and ask the question, without a pause. Then it waits. After a wrong answer, it draws the sum as dots without the answer and without a question, and the dots stay up while the learner counts. Claude can forget rules in a long conversation, so also put the next action in the answer of each tool. Let the board open with a welcome that says how to turn on voice mode, and start with the first drawing only when the learner is ready.
```

*Check:* deploy it and have a whole lesson by voice. Say nothing except your answers. Does the lesson ever stop and wait for you?

**4. Compare.**

```text
Now compare this folder with ../step-02-teach-then-ask. List the three most important differences in design, not in style. For each one, say which version you would keep, and why.
```

## What is still missing

- The board guesses how long the explanation takes. It can't hear Claude's voice.
- The board opens only when you start by typing, not by voice.
- Anyone who has the address can use it, because there is no sign-in.
- The tutor forgets you when the lesson ends.
- It knows only this one lesson.
