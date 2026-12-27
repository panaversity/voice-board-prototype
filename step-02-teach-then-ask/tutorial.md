# Tutorial: code step 02 by hand

In step 01, one board held a whole idea and its question. The example stayed up while the learner answered, so the learner could simply copy it. In this tutorial you change three things:

- A board teaches or asks, but never both.
- The lesson is cut into short parts, and every part has its own board.
- The server waits until Claude's voice has finished before it shows the next board.

There are two ways to build this step:

- **This tutorial**, when you want to understand every line. You type the changes yourself.
- The **[prompts in the README](README.md#build-it-yourself)**, when you want to practise building with Claude Code.

This tutorial starts from the code of step 01. The [tutorial of step 01](../step-01-voice-and-blackboard/tutorial.md) explains the words that you need here: tool, resource, Durable Object, and polling.

| Part | What changes |
| --- | --- |
| 1 | A copy of step 01, to work in |
| 2 | The board opens with a welcome |
| 3 | A question stands alone, and Claude gets a tool to ask one |
| 4 | The lesson is cut into short parts |
| 5 | Claude gets the words of one part at a time |
| 6 | The server waits for the voice |
| 7 | New rules for the teacher, and small clean-ups |
| 8 | A comparison with our code, and one test that you break on purpose |
| 9 | A real lesson by voice |

## The problem behind this step

It sounds easy: show the drawing, talk, then show the question. Our first version did that, and it failed in a real lesson.

Claude writes its whole answer quickly, as text. The voice then reads it aloud, much more slowly. So Claude calls for the next board while the voice is still in the middle of the last sentence. If the server shows the new board at once, the learner hears about three dots and looks at something else.

The server can't hear the voice. But it can count words. A calm voice says about 3 words in a second, so 12 words need about 4 seconds. That is only a guess, and a guess about a long explanation can be wrong by many seconds. A guess about one short sentence is wrong for a moment at most.

That is the main idea of this step: **when you can't measure something long, cut it into short pieces.**

## How to follow this tutorial

It works as in step 01. One sentence above each piece of code tells you what to do: **create** a file, **find** some lines and **add** or **replace** something, or **delete** lines. Empty lines at the start or end of a block only keep the code tidy.

The commands are for macOS and Linux. On Windows, run them in WSL or Git Bash.

## Part 1: Copy step 01

Open a terminal in the folder that holds the step folders and your `my-step-01`. If you skipped step 01, write `step-01-voice-and-blackboard` instead of `my-step-01` in the first line. Run this:

```sh
cp -R my-step-01 my-step-02
cd my-step-02
npm pkg set name=my-step-02 version=0.8.0 description="Step 02: the blackboard teaches first, then shows only the question"
npm install
npm test
```

`npm pkg set` changes three lines in `package.json`. The tests are still the ones from step 01, and you should see `17 passed`.

## Part 2: Open with a welcome

In step 01, the first drawing was on the board at once. But the learner still has to turn on voice mode, and the drawing shouldn't wait there without an explanation. So the board now opens with two short instructions.

In `src/tools.ts`, find this:

```ts
const BOARDS = prepared as Drawing[];
```

Add this below it:

```ts
const WELCOME: Drawing = { title: "Let's learn maths", blocks: [{ type: "bullets", items: ["Turn on voice mode.", "Say \"Start teaching.\""] }] };
```

In `src/tools.ts`, find this:

```ts
    const id = await lessons().start(BOARDS[0]);
```

Replace it with this:

```ts
    const id = await lessons().start(WELCOME);
```

Claude must know that this is not a lesson yet. In `src/tools.ts`, find this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with board 1 on it. It does not open when the learner started by voice. If they did, first ask whether they can see it. Otherwise explain board 1 aloud.\n\n${TEACHING_RULES}\n\nPrepared boards:\n${boardList}\n\n---\n\n${lessonText}`);
```

Replace it with this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with a welcome on it. Don't teach yet. Say in one sentence that the learner can turn on voice mode and say \"start teaching\". If they are already speaking to you, or say that they are ready, call show_board with board 1.\n\n${TEACHING_RULES}\n\nPrepared boards:\n${boardList}\n\n---\n\n${lessonText}`);
```

The last sentence before the rules matters. Some learners are already speaking when the board opens, and they should not hear how to turn on their voice.

### Run it

Two tests expect the old beginning. In `test/server.test.ts`, find this:

```ts
test("the first board is up before Claude calls anything else", async () => {
  const { steps } = news(await poll(await startLesson(), 0));
  expect(steps.map((s) => s.title)).toEqual([boards[0].title]);
});
```

Replace it with this:

```ts
test("the board opens with a welcome", async () => {
  const { steps } = news(await poll(await startLesson(), 0));
  expect(steps.map((s) => s.title)).toEqual(["Let's learn maths"]);
});
```

In `test/server.test.ts`, find this:

```ts
  expect(lesson).toMatch(/It does not open when the learner started by voice/);
```

Replace it with this:

```ts
  expect(lesson).toMatch(/Don't teach yet/);
```

Run this:

```sh
npm test
```

You should see `17 passed`.

## Part 3: A question stands alone

### The board

When a step has a question, the title and the drawing disappear, and the question becomes large. In `src/board.html`, find this:

```css
  #question { border-top: 1px solid var(--line); padding: 14px 0; display: grid; gap: 10px; }
```

Replace it with this:

```css
  #question { flex: 1; display: grid; align-content: center; gap: 24px; padding: 22px 0; }
  #question-text { font-size: 38px; line-height: 1.25; font-weight: 600; text-wrap: balance; }
  #question button { font-size: 24px; padding: 12px 24px; }
```

In `src/board.html`, find this:

```js
function showQuestion(step, number) {
  $("question").hidden = !step.question;
```

Replace it with this:

```js
function showQuestion(step, number) {
  // A question stands alone: the title and the drawing make room for it.
  $("question").hidden = !step.question;
  $("title").hidden = $("drawing").hidden = Boolean(step.question);
```

One line hides both elements. `Boolean(...)` turns a question into `true`, and no question into `false`.

The last drawing isn't lost. It is still in `steps`, so the learner can go back to it with **Previous**. The comments in the file should say what is true now. In `src/board.html`, find this:

```js
let steps = [];
let shown = 0;              // the step on screen, counted from 1
let inView = true;
const picked = new Map();   // step -> tapped answer
```

Replace it with this:

```js
let steps = [];             // everything the server has sent
let shown = 0;              // the one on screen, counted from 1
let inView = true;
const picked = new Map();   // question -> tapped answer
```

### A tool to ask

Claude needs a way to ask its own question, for example when the learner wants more practice. That is a new tool, `ask_question`. It has a question and answers to tap, but no blocks.

After a drawing, Claude should explain. After a question, it should ask and then be quiet. So `tellClaude` can't end with the same sentence every time. It gets a second input, `next`. In `src/tools.ts`, find this:

```ts
function tellClaude(seen: Seen | null) {
```

Replace it with this:

```ts
function tellClaude(seen: Seen | null, next: string) {
```

In `src/tools.ts`, find this:

```ts
  if (drawn && onScreen !== false) return text(`Step ${step} is on the board. Now explain it aloud.${taps}`);
```

Replace it with this:

```ts
  if (drawn && onScreen !== false) return text(`Step ${step} is on the board. ${next}${taps}`);
```

In `src/tools.ts`, find this:

```ts
  return text(`The board has not confirmed step ${step}. It last answered ${silentSeconds} seconds ago. Explain the idea in words, without pointing at the board, and ask the learner whether they can see it.${taps}`);
}
```

Add this below it:

```ts

const ASK_NOW = "Only the question is there. Ask it aloud now, then stop and wait for the answer.";
```

Now give the two old tools their sentence. You will improve both later. In `src/tools.ts`, find this:

```ts
  }, async ({ lesson_id, board }) => tellClaude(await lessons().show(lesson_id, BOARDS[board - 1], "prepared")));
```

Replace it with this:

```ts
  }, async ({ lesson_id, board }) => tellClaude(await lessons().show(lesson_id, BOARDS[board - 1], "prepared"), "Now explain it aloud."));
```

In `src/tools.ts`, find this:

```ts
    return tellClaude(await lessons().show(lesson_id, drawing, "new"));
  });
```

These lines are the end of `draw_step`. The new code has the same end, and then the whole new tool.

Replace it with this:

```ts
    return tellClaude(await lessons().show(lesson_id, drawing, "new"), "Now explain it aloud.");
  });

  server.registerTool("ask_question", {
    title: "Ask on the blackboard",
    description: "Wipe the blackboard and show only a new question, without a drawing before it, such as for extra practice. Call it before you ask the question aloud.",
    inputSchema: z.object({
      lesson_id: z.string(),
      question: z.string().min(1).max(160).describe("The question you will ask aloud."),
      options: z.array(z.string().max(60)).max(4).optional().describe("Answers the learner may tap."),
    }),
    annotations: writes,
  }, async ({ lesson_id, ...asked }) => tellClaude(await lessons().show(lesson_id, { title: "Your turn", blocks: [], ...asked }, "new"), ASK_NOW));
```

A drawing can no longer bring its own question. In `src/tools.ts`, delete this:

```ts
      question: z.string().max(160).optional().describe("The question you will ask aloud."),
      options: z.array(z.string().max(60)).max(4).optional().describe("Answers the learner may tap."),
```

The prepared boards still have a drawing and a question together, so for now a question would hide its own drawing. Part 4 fixes that.

### Run it

In `test/server.test.ts`, find this:

```ts
test("every sum on the prepared boards is right", () => {
```

Add this above it:

```ts
test("a question of its own has no drawing", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("ask_question", { lesson_id: id, question: "What is 2 + 2?", options: ["3", "4"] }), drawStep(id, 2)]);
  expect(drawing).toMatchObject({ blocks: [], question: "What is 2 + 2?", options: ["3", "4"] });
  expect(words(answer)).toMatch(/Only the question is there/);
});

```

Run this:

```sh
npm test
```

You should see `18 passed`.

## Part 4: Cut the lesson into short parts

Look at the first idea of the lesson, adding. In step 01 it was one board. Now it has four:

| Board | What it shows | What Claude says |
| --- | --- | --- |
| 1 | 3 dots + 2 dots | Here are three dots. And here are two more dots. |
| 2 | 5 dots, `3 + 2 = 5` | Put them together and count them all. There are five. So three plus two is five. |
| 3 | 3 → 4 → 5 | Here is a quick way. Start at the bigger number, three, and count on: four, five. |
| 4 | What is 4 + 3? | |

Two rules make a good part:

- **The words are short.** We allow 18 words, which is about 7 seconds.
- **Everything that the words explain is on that drawing.** The learner never has to remember the board before.

The words are in a new field, `say`. They are part of the lesson now, not something that Claude makes up. Only then can the server know how long they take.

The lesson files are content, so copy them. In `lesson.md`, only section 6 is different: it now has an example with sweets before the question with eggs. Run this:

```sh
cp ../step-02-teach-then-ask/lesson/boards.json ../step-02-teach-then-ask/lesson/lesson.md lesson/
```

Read `lesson/boards.json` before you go on. Read the `say` texts aloud, one after the other.

### A type for the new boards

A prepared board is no longer the same as a drawing. It has `say`, which the learner's board must never get, and a question has no title and no blocks. So it gets a type of its own. In `src/tools.ts`, find this:

```ts
import type { Drawing, Seen } from "./lessons.ts";
```

Replace it with this:

```ts
import type { Block, Drawing, Seen } from "./lessons.ts";
```

In `src/tools.ts`, find this:

```ts
const BOARDS = prepared as Drawing[];
```

Replace it with this:

```ts
// A board teaches one short part, and `say` is what the teacher says about it. Or it only asks a question.
type Board = { title?: string; blocks?: Block[]; say?: string; question?: string; options?: string[] };
const BOARDS = prepared as Board[];
```

### Show one part

In `src/tools.ts`, find this:

```ts
  }, async ({ lesson_id, board }) => tellClaude(await lessons().show(lesson_id, BOARDS[board - 1], "prepared"), "Now explain it aloud."));
```

Replace it with this:

```ts
  }, async ({ lesson_id, board }) => {
    const { say, title = "Your turn", blocks = [], ...asked } = BOARDS[board - 1];
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared");
    return tellClaude(seen, say ? `Say this aloud: "${say}"` : ASK_NOW);
  });
```

The second line takes the board apart. `say` is for Claude. A question gets the title "Your turn" and an empty list of blocks. Everything that is left, the question and its answers, goes into `asked`.

### Don't show Claude the whole plan

In step 01, Claude got a list of all boards. With 21 short boards, such a list would only invite it to run ahead. Now it gets only the places where a new idea begins, so that it can jump when a learner asks for multiplying. In `src/tools.ts`, find this:

```ts
const boardList = BOARDS.map((b, i) => `${i + 1}. ${b.title}. Ask: ${b.question}`).join("\n");
```

Replace it with this:

```ts
// Where each idea begins: the first board, and every board after a question.
const ideaList = BOARDS.flatMap((b, i) => (i === 0 || BOARDS[i - 1].question ? [`Board ${i + 1}: ${b.title}`] : [])).join("\n");
```

In `src/tools.ts`, find this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with a welcome on it. Don't teach yet. Say in one sentence that the learner can turn on voice mode and say \"start teaching\". If they are already speaking to you, or say that they are ready, call show_board with board 1.\n\n${TEACHING_RULES}\n\nPrepared boards:\n${boardList}\n\n---\n\n${lessonText}`);
```

Replace it with this:

```ts
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with a welcome on it. Don't teach yet. Say in one sentence that the learner can turn on voice mode and say \"start teaching\". If they are already speaking to you, or say that they are ready, call show_board with board 1.\n\n${TEACHING_RULES}\n\nWhere each idea begins:\n${ideaList}\n\n---\n\n${lessonText}`);
```

Nobody has to mark the beginnings by hand. An idea begins at the first board, and at every board after a question.

### Run it

The rules for a good part become a test, so that nobody forgets them when they write a new lesson. In `test/server.test.ts`, find this:

```ts
test("a question of its own has no drawing", async () => {
```

Add this above it:

```ts
test("every part is short, and every question comes after a part", () => {
  boards.forEach((b, i) => {
    if (b.question) return expect(boards[i - 1].say, b.question).toBeTruthy();
    expect(b.say!.split(" ").length, b.say).toBeLessThanOrEqual(18);
  });
  expect(boards.at(-1)!.question).toBeTruthy();
});

```

Only boards with a drawing can go through `draw_step` now. In `test/server.test.ts`, find this:

```ts
  const results = await Promise.all(boards.map((b) => call("draw_step", { lesson_id: id, ...b })));
```

Replace it with this:

```ts
  const results = await Promise.all(boards.filter((b) => b.blocks).map((b) => call("draw_step", { lesson_id: id, ...b })));
```

The new lesson has a longer sum, `4 + 4 + 4 = 12`, and the old test understands only two numbers. In `test/server.test.ts`, find this:

```ts
  const sums = JSON.stringify(boards).match(/\d+ [+−×÷] \d+ = \d+/g) ?? [];
  expect(sums.length).toBeGreaterThan(3);
  for (const sum of sums) {
    const [a, sign, b, , answer] = sum.split(" ");
    const results: Record<string, number> = { "+": +a + +b, "−": +a - +b, "×": +a * +b, "÷": +a / +b };
    expect(results[sign], sum).toBe(+answer);
  }
```

Replace it with this:

```ts
  const sums = JSON.stringify(boards).match(/\d+(?: [+−×÷] \d+)+ = \d+/g) ?? [];
  expect(sums.length).toBeGreaterThan(3);
  const work: Record<string, (a: number, b: number) => number> = { "+": (a, b) => a + b, "−": (a, b) => a - b, "×": (a, b) => a * b, "÷": (a, b) => a / b };
  for (const sum of sums) {
    const [left, right] = sum.split(" = ");
    const [first, ...rest] = left.split(" ");
    let total = +first;
    for (let i = 0; i < rest.length; i += 2) total = work[rest[i]](total, +rest[i + 1]);
    expect(total, sum).toBe(+right);
  }
```

Run this:

```sh
npm test
```

You should see `19 passed`.

## Part 5: The words of one part at a time

Claude now gets a drawing and the words for it. What should it do after the words? It should go on, without waiting. This was our first big problem: Claude explained a board and stopped, and the learner had to say something before the lesson went on.

A rule at the start of the lesson is easy to forget in a long conversation. The answer of a tool arrives at exactly the right moment. So each answer says three things: say these words, then call this tool with this number, and don't stop.

In `src/tools.ts`, find this:

```ts
const ASK_NOW = "Only the question is there. Ask it aloud now, then stop and wait for the answer.";
```

Add this below it:

```ts

// What Claude does with a prepared board. It gets the words of one part at a time, so it can't run ahead of the board.
function nextAction(number: number, say?: string): string {
  if (say) return `Say exactly this now: "${say}"\nThen, in the same turn, call show_board with board ${number + 1}. Don't stop and don't wait for the learner.`;
  const after = number < BOARDS.length ? `When it is right, call show_board with board ${number + 1}.` : "This was the last board. When it is right, offer more practice.";
  return `Only the question is there. Ask it aloud now: "${BOARDS[number - 1].question}"\nThen stop and wait for the answer. ${after}`;
}
```

Claude can't talk about a drawing before it is there, because it doesn't have the words yet. They come back only after the board has drawn the part.

A part after a question should begin with a reaction to the learner's answer. If Claude added that by itself, the server would count too few words. So the server adds it. In `src/tools.ts`, find this:

```ts
const WELCOME: Drawing = { title: "Let's learn maths", blocks: [{ type: "bullets", items: ["Turn on voice mode.", "Say \"Start teaching.\""] }] };
```

Add this below it:

```ts
const PRAISE = "Yes, that is right.";
```

In `src/tools.ts`, find this:

```ts
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared");
    return tellClaude(seen, say ? `Say this aloud: "${say}"` : ASK_NOW);
```

Replace it with this:

```ts
    const afterAnswer = board > 1 && BOARDS[board - 2].question;
    const words = say && afterAnswer ? `${PRAISE} ${say}` : say;
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared");
    return tellClaude(seen, nextAction(board, words));
```

Boards count from 1 and lists count from 0, so `BOARDS[board - 1]` is this board, and `BOARDS[board - 2]` is the one before it.

Is it safe to say "Yes, that is right"? Yes, because Claude calls for the next board only after a right answer. After a wrong one, it uses `draw_step`.

### Run it

The first new test checks that board 1 brings its own words, and not the words of board 2. The second one checks a question, and the board after it. In `test/server.test.ts`, find this:

```ts
test("every part is short, and every question comes after a part", () => {
```

Add this above it:

```ts
test("Claude gets the words of one part, and the number of the next board", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("show_board", { lesson_id: id, board: 1 }), drawStep(id, 2)]);
  expect(drawing).not.toHaveProperty("say");
  expect(words(answer)).toContain(boards[0].say);
  expect(words(answer)).not.toContain(boards[1].say);
  expect(words(answer)).toMatch(/in the same turn, call show_board with board 2/);
});

test("a prepared question stands alone, and the board after it starts at once", async () => {
  const id = await startLesson();
  const question = boards.findIndex((b) => b.question) + 1;
  const [asked, drawing] = await Promise.all([call("show_board", { lesson_id: id, board: question }), drawStep(id, 2)]);
  expect(drawing.blocks).toEqual([]);
  expect(words(asked)).toMatch(/stop and wait for the answer/);
  const sent = Date.now();
  const [next] = await Promise.all([call("show_board", { lesson_id: id, board: question + 1 }), drawStep(id, 3)]);
  expect(Date.now() - sent).toBeLessThan(1500);
  expect(words(next)).toMatch(/Yes, that is right/);
});

```

Run this:

```sh
npm test
```

You should see `21 passed`.

## Part 6: Wait for the voice

Now the lesson runs by itself, but much too fast. Claude calls for board 2 as soon as it has written the words of board 1, and the voice has only just begun.

The server knows which words Claude is saying. So it can work out when the voice should be finished, and hold the next board until then. Claude's call simply takes a few seconds longer, and Claude can't go on without the answer.

```text
Claude:  [writes part 1][calls for board 2 .......... waits ..........][writes part 2]
Voice:         [ says part 1 ................................ ]             [ says part 2
Board:   [ shows part 1                                        ][ shows part 2
```

### Turn words into seconds

The time is one third of a second for each word, and one second for the voice to start. In `src/tools.ts`, find this:

```ts
const PRAISE = "Yes, that is right.";
```

Add this above it:

```ts
// A calm voice says about 3 words in a second, and needs a moment to start.
const speakingSeconds = (words: string) => words.trim().split(/\s+/).length / 3 + 1;
```

If the boards don't fit the voice in your lessons, the 3 in this line is the number to change.

### Remember when the voice will be free

`voiceBusyUntil` is a moment in time, in milliseconds, like `Date.now()`. It belongs to `Live`, not to `Lesson`, because after a restart it means nothing. In `src/lessons.ts`, find this:

```ts
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null; waiting: Set<() => void> };
```

Replace it with this:

```ts
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null; waiting: Set<() => void>; voiceBusyUntil: number };
```

In `src/lessons.ts`, find this:

```ts
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null, waiting: new Set() };
```

Replace it with this:

```ts
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null, waiting: new Set(), voiceBusyUntil: 0 };
```

A `0` is far in the past, so it means that the voice is free.

### Hold the next board

`show` gets one more input: how many seconds Claude will speak about this drawing. In `src/lessons.ts`, find this:

```ts
  // Adds a drawing, waits until the board has drawn it, and says what the learner can see.
  async show(id: string, drawing: Drawing, kind: "prepared" | "new"): Promise<Seen | null> {
```

Replace it with this:

```ts
  // Waits until Claude's voice has finished the last part, adds a drawing, waits until the board has drawn it,
  // and says what the learner can see. `speaking` is how many seconds Claude will talk about this drawing.
  async show(id: string, drawing: Drawing, kind: "prepared" | "new", speaking: number): Promise<Seen | null> {
```

Before it adds the new step, it waits for the rest of the time. In `src/lessons.ts`, find this:

```ts
    const sent = Date.now();
```

Add this above it:

```ts
    const held = Math.max(0, live.voiceBusyUntil - Date.now());
    if (held) await new Promise((resolve) => setTimeout(resolve, held));
```

`Math.max(0, ...)` matters. If the learner thought about a question for a minute, the moment is long gone and the difference is negative. Then there is nothing to wait for.

The new step isn't in the list during this wait, so the board can't get it too early. The board keeps asking as usual, and the old drawing stays up while the voice explains it.

When does the voice start? After Claude has received the answer, and that is after the board has drawn the step. So the clock starts there. In `src/lessons.ts`, find this:

```ts
    this.log(id, drawn ? "step_drawn" : "step_not_confirmed", { step, waited_ms: Date.now() - sent, on_screen: live.onScreen });
```

Add this below it:

```ts
    live.voiceBusyUntil = speaking ? Date.now() + speaking * 1000 : 0;
```

After a question, `speaking` is 0. Then Claude waits for the learner, and the next board should come at once.

The log should show how long each board was held, or you will have to guess again. In `src/lessons.ts`, find this:

```ts
    this.log(id, "step_sent", { step, kind, title: drawing.title });
```

Replace it with this:

```ts
    this.log(id, "step_sent", { step, kind, title: drawing.question ?? drawing.title, waited_for_voice_ms: held });
```

### Tell `show` how long Claude speaks

Every tool that draws now passes the seconds. In `src/tools.ts`, find this:

```ts
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared");
```

Replace it with this:

```ts
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared", words ? speakingSeconds(words) : 0);
```

`words` already has "Yes, that is right." in it, so those four words are counted too.

A question has nothing to wait for. In `src/tools.ts`, find this:

```ts
  }, async ({ lesson_id, ...asked }) => tellClaude(await lessons().show(lesson_id, { title: "Your turn", blocks: [], ...asked }, "new"), ASK_NOW));
```

Replace it with this:

```ts
  }, async ({ lesson_id, ...asked }) => tellClaude(await lessons().show(lesson_id, { title: "Your turn", blocks: [], ...asked }, "new", 0), ASK_NOW));
```

`draw_step` is different, because Claude writes those words itself. Sometimes another board follows in the same turn, and then the server needs the words. Sometimes Claude draws dots after a wrong answer and waits for the learner. So `say` is optional here. In `src/tools.ts`, find this:

```ts
      highlight: z.string().max(80).optional().describe("The exact text of one box or bullet to light up."),
```

Add this below it:

```ts
      say: z.string().max(400).optional().describe("The words you will say about the drawing, when another board follows in the same turn. The next board waits for them. Leave it out when you wait for the learner."),
```

In `src/tools.ts`, find this:

```ts
  }, async ({ lesson_id, ...drawing }) => {
```

Replace it with this:

```ts
  }, async ({ lesson_id, say, ...drawing }) => {
```

In `src/tools.ts`, find this:

```ts
    return tellClaude(await lessons().show(lesson_id, drawing, "new"), "Now explain it aloud.");
```

Replace it with this:

```ts
    const next = say ? "Say your words now. Then call the next tool in the same turn." : "Now talk about it aloud. The drawing stays up while you wait for the learner.";
    return tellClaude(await lessons().show(lesson_id, drawing, "new", say ? speakingSeconds(say) : 0), next);
```

### Run it

The new test says three words, which need 2 seconds. Then it asks a question at once, and checks two things: the question isn't on the board yet, and it comes after about 2 seconds. In `test/server.test.ts`, find this:

```ts
test("a prepared question stands alone, and the board after it starts at once", async () => {
```

Add this above it:

```ts
test("the next board waits until Claude's voice has finished the last part", async () => {
  const id = await startLesson();
  await Promise.all([call("draw_step", step(id, { say: "Three words now" })), drawStep(id, 2)]); // 3 words: 2 seconds
  const spoken = Date.now();
  const asking = call("ask_question", { lesson_id: id, question: "What is 2 + 2?" });
  expect(news(await poll(id, 2)).total).toBe(2);
  await Promise.all([asking, drawStep(id, 3)]);
  expect(Date.now() - spoken).toBeGreaterThan(1800);
});

```

Run this:

```sh
npm test
```

You should see `22 passed`. That is every test of this step.

The report should show the new number too. In `scripts/report.mjs`, find this:

```js
console.log("  From one drawing to Claude's next call (explaining, your answer and thinking together):");
```

Add this above it:

```js
const held = sent.map((e) => e.waited_for_voice_ms).filter(Boolean);
if (held.length) console.log(`  Boards held for the voice: ${held.length}, for ${(Math.min(...held) / 1000).toFixed(1)} to ${(Math.max(...held) / 1000).toFixed(1)}s`);
```

## Part 7: New rules for the teacher

The code is ready, but Claude still has the rules of step 01. They say that it should start at once, explain in its own words, and end every board with a question. All three are wrong now.

In `src/tools.ts`, find this:

```ts
- After start_lesson, start speaking at once. Explain the first board without calling a tool.
```

Replace it with this:

```ts
- After start_lesson, don't teach yet. Say only that the board is open, and that the learner can turn on voice mode and say "start teaching". When they are ready, call show_board with board 1.
```

In `src/tools.ts`, find this:

```ts
- For each new idea, make one call first: show_board for the next prepared board. Then explain it aloud in two to four short sentences, and name what you point at.
- Use draw_step only when a prepared board does not fit, such as a new sum or a second explanation after a wrong answer.
- End with one short question. Stop, and wait for the learner's answer. Respond to it before you move on.
```

Replace it with this:

```ts
- The lesson is cut into short parts, and every part has its own board. Call show_board, say the words that come back with it, and then call show_board for the next board, all in the same turn. Go on like this until a board asks a question.
- Never stop between two parts, and never ask whether the learner is ready. If you stop, the lesson stands still until the learner says something.
- Never say anything about a part before its board is up. Say the words that come with the board, and add nothing.
- Call for the next board as soon as you have written the words. The tool waits until your voice has finished, so the call may take some seconds. Never call two tools at the same time.
- When a board asks a question, ask it aloud, and then stop and wait for the answer. When the answer is right, call show_board for the next board before you say anything.
- Use draw_step and ask_question only when no prepared board fits, such as for extra practice or after a wrong answer.
```

In `src/tools.ts`, find this:

```ts
- After a wrong answer, don't give the right one. Draw the sum as dots, without the answer, and let the learner count.
```

Replace it with this:

```ts
- After a wrong answer, don't give the right one. Call draw_step with the sum as dots, without the answer and without say. Then ask the learner to count, and wait.
```

Look at the rule "Never stop between two parts". It also gives the reason: if Claude stops, the lesson stands still. A rule with a reason is easier to follow, for people and for Claude.

After a wrong answer there is an exception to the main idea of this step. The dots stay on the board while the learner counts them, because now the drawing is the task.

The descriptions of two tools have to change too. In `src/tools.ts`, find this:

```ts
    description: "Show a prepared board on the blackboard that is already open. This is the fast way to move on. Call it before you explain the idea aloud.",
```

Replace it with this:

```ts
    description: "Show a prepared board on the blackboard that is already open. Each board is one short part of the lesson, or a question. The answer brings the words to say. If your voice is still busy with the last part, the board waits for it.",
```

In `src/tools.ts`, find this:

```ts
    description: "Draw something new on the blackboard that is already open, when no prepared board fits. Call it before you explain the idea aloud.",
```

Replace it with this:

```ts
    description: "Draw something new on the blackboard that is already open, when no prepared board fits. Call it before you talk about the drawing. The drawing stays up until the next board.",
```

### Small clean-ups

The version tells you later which code is running. In `src/tools.ts`, find this:

```ts
  const server = new McpServer({ name: "voice-board", version: "0.5.3" }, { instructions: TEACHING_RULES });
```

Replace it with this:

```ts
  const server = new McpServer({ name: "voice-board", version: "0.8.0" }, { instructions: TEACHING_RULES });
```

The comment at the top should describe the four tools. In `src/tools.ts`, find this:

```ts
// Claude sees three tools: start_lesson opens the blackboard with the first drawing on it,
// show_board shows a prepared drawing, and draw_step draws something new.
```

Replace it with this:

```ts
// Claude sees four tools: start_lesson opens the blackboard with a welcome on it,
// show_board shows a prepared board, draw_step draws something new, and ask_question asks something new.
// The board teaches or asks, never both. Every short part of the lesson has its own board,
// and the server holds the next board until Claude's voice should have finished the last part.
```

The board reports only one kind of event, a tapped answer. So the method can have a clearer name and one input less. In `src/lessons.ts`, find this:

```ts
  // Something the learner did on the board.
  note(id: string, event: "answer", detail: string, step?: number): boolean {
```

Replace it with this:

```ts
  // The learner tapped an answer.
  answer(id: string, detail: string, step?: number): boolean {
```

In `src/lessons.ts`, find this:

```ts
    this.log(id, event, { step, detail });
```

Replace it with this:

```ts
    this.log(id, "answer", { step, detail });
```

In `src/tools.ts`, find this:

```ts
      event: z.enum(["answer"]),
```

Replace it with this:

```ts
      event: z.literal("answer"),
```

In `src/tools.ts`, find this:

```ts
  }, async ({ lesson_id, event, step, detail }) => (await lessons().note(lesson_id, event, detail, step)) ? text("ok") : noLesson());
```

Replace it with this:

```ts
  }, async ({ lesson_id, step, detail }) => (await lessons().answer(lesson_id, detail, step)) ? text("ok") : noLesson());
```

### Run it

Run this:

```sh
npm test
```

You should still see `22 passed`.

## Part 8: Compare, and break it on purpose

Compare your code with ours. Run this:

```sh
git diff --no-index ../step-02-teach-then-ask/src src
git diff --no-index ../step-02-teach-then-ask/test test
git diff --no-index ../step-02-teach-then-ask/scripts scripts
```

If you see nothing, your code is the same as ours. If you see lines, look at each one. Is it a mistake, or did you choose something better?

Now take the wait away. In `src/lessons.ts`, put `//` in front of the line that starts with `if (held)`, and run `npm test`. One test should fail: "the next board waits until Claude's voice has finished the last part". Undo the change.

## Part 9: Teach a lesson by voice

This deploy takes the place of the version that is on your Cloudflare account under the name `voice-board`, also when that is our step 01 or step 02. Your address stays the same, so you don't have to add the connector again. If you have never deployed a step, read [Part 8 of the step 01 tutorial](../step-01-voice-and-blackboard/tutorial.md#part-8-a-log-and-the-internet) first. Run this:

```sh
npm run deploy
```

Wait a minute. Then have a lesson:

1. Start a new chat with voice mode off. Turn the connector on, type `Teach me math.` and wait until the board opens.
2. Turn on voice mode and say "Start teaching."
3. Say nothing while Claude explains. The board should change for every part, without any help from you.
4. When Claude asks, only the question should be on the board. Answer it.
5. Give one wrong answer. Claude should draw dots, and they should stay while you count.

Then look at the log. Run this:

```sh
npm run report
```

Look for the line "Boards held for the voice". In one of our lessons, the server held six boards, for about 3 to 5 seconds each. Without the wait, each of those boards would have come too early.

### If something goes wrong

| What you see | What to change |
| --- | --- |
| The board changes before Claude has finished a part | Lower the 3 in `speakingSeconds`, for example to 2.7. |
| Claude is silent before each new part | Raise the 3 in `speakingSeconds`, for example to 3.3. |
| Claude stops after a part and waits for you | Look at `nextAction`. Does the answer still say what to do in the same turn? |
| Claude says more than the prepared words | Look at the rule "Say the words that come with the board, and add nothing." |
| The drawing is still there during a question | Look at the line with `Boolean(step.question)` in `src/board.html`. |
| Claude teaches as in step 01 | Wait a minute after the deploy, and start a new chat. |

Change one number at a time, deploy, and have another lesson.

## What you learned

- Claude writes faster than its voice speaks, so a program that works with the voice has to wait for it.
- You can't hear the voice, but you can count its words. The guess is good enough when each piece is short.
- The answer of a tool is the best place to say what to do next, because it arrives at the right moment.
- When Claude gets only the words of one part, it can't run ahead of the board.

Our first two versions of this step passed all their tests, and both failed in the first real lesson. The [README](README.md#what-went-wrong-first) tells that story. Tests show that the code does what you meant. Only a lesson shows whether you meant the right thing.
