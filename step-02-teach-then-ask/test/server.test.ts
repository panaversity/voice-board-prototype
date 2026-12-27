import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";
import { afterAll, beforeAll, expect, test } from "vitest";
import boards from "../lesson/boards.json";
import type { Drawing, LogLine } from "../src/lessons.ts";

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
const news = (result: Result) => result.structuredContent as { steps: Drawing[]; total: number };
const startLesson = async () => words(await call("start_lesson")).match(/^lesson_id: (\w+)/)![1];
const poll = (lesson_id: string, have: number, on_screen = true) => call("board_poll", { lesson_id, have, on_screen });
const step = (lesson_id: string, more = {}) => ({ lesson_id, title: "The loop", blocks: [{ type: "boxes", items: ["Call", "Run"], connect: "loop" }], ...more });

// Plays the board: asks for news until step `n` arrives, then confirms it.
async function drawStep(id: string, n: number, onScreen = true): Promise<Drawing> {
  let got;
  do { got = news(await poll(id, n - 1, onScreen)); } while (got.total < n);
  await poll(id, n, onScreen);
  return got.steps[0];
}

test("only start_lesson opens a screen, and the board's tools are for the board only", async () => {
  const { tools } = await client.listTools();
  const ui = Object.fromEntries(tools.map((t) => [t.name, (t._meta?.ui ?? {}) as { resourceUri?: string; visibility?: string[] }]));
  expect(ui.start_lesson.resourceUri).toBe("ui://voice-board/board.html");
  expect(ui.show_board.resourceUri).toBeUndefined();
  expect(ui.draw_step.resourceUri).toBeUndefined();
  expect(ui.board_poll.visibility).toEqual(["app"]);
  expect(ui.board_event.visibility).toEqual(["app"]);
});

test("Claude can tell that \"teach me math\" starts the lesson", async () => {
  const { tools } = await client.listTools();
  expect(tools.find((t) => t.name === "start_lesson")!.description).toMatch(/teach me math/);
  expect(client.getInstructions()).toMatch(/Never say that the board is up when a tool says it has not opened/);
  expect(client.getInstructions()).toMatch(/asks to learn or practise maths, call start_lesson/);
});

test("the board page carries its own client and asks for no outside website", async () => {
  const { contents: [page] } = await client.readResource({ uri: "ui://voice-board/board.html" });
  const html = (page as { text: string }).text;
  expect(page.mimeType).toBe("text/html;profile=mcp-app");
  expect(html).toMatch(/globalThis\.ExtApps=/);
  expect(html).not.toMatch(/<script[^>]+src=|<link/);
  expect(html).not.toMatch(/This wait is too long|Test this browser's voice/);
});

test("the board opens with a welcome", async () => {
  const { steps } = news(await poll(await startLesson(), 0));
  expect(steps.map((s) => s.title)).toEqual(["Let's learn maths"]);
});

test("draw_step answers after the board confirms the step", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("draw_step", step(id)), drawStep(id, 2)]);
  expect(drawing.blocks[0].connect).toBe("loop");
  expect(words(answer)).toMatch(/^Step 2 is on the board/);
});

test("show_board puts the prepared board up", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("show_board", { lesson_id: id, board: 3 }), drawStep(id, 2)]);
  expect(drawing.title).toBe(boards[2].title);
  expect(words(answer)).toMatch(/^Step 2 is on the board/);
  expect((await call("show_board", { lesson_id: id, board: boards.length + 1 })).isError).toBe(true);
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

test("a tapped answer reaches Claude with the next step, once", async () => {
  const id = await startLesson();
  await call("board_event", { lesson_id: id, event: "answer", step: 1, detail: "The program" });
  const [first] = await Promise.all([call("draw_step", step(id)), drawStep(id, 2)]);
  const [second] = await Promise.all([call("draw_step", step(id)), drawStep(id, 3)]);
  expect(words(first)).toMatch(/The learner tapped "The program" on step 1/);
  expect(words(second)).not.toMatch(/tapped/);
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

test("every prepared board follows the rules for a new drawing", async () => {
  const id = await startLesson();
  const results = await Promise.all(boards.filter((b) => b.blocks).map((b) => call("draw_step", { lesson_id: id, ...b })));
  for (const result of results) expect(result.isError, words(result)).not.toBe(true);
});

test("Claude gets the whole lesson and the teaching rules", async () => {
  const lesson = words(await call("start_lesson"));
  expect(lesson).toMatch(/Basic maths you can count/);
  expect(lesson).toMatch(/You are teaching aloud/);
  expect(lesson).toMatch(/Don't teach yet/);
});

test("Claude gets the words of one part, and the number of the next board", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("show_board", { lesson_id: id, board: 1 }), drawStep(id, 2)]);
  expect(drawing).not.toHaveProperty("say");
  expect(words(answer)).toContain(boards[0].say);
  expect(words(answer)).not.toContain(boards[1].say);
  expect(words(answer)).toMatch(/in the same turn, call show_board with board 2/);
});

test("the next board waits until Claude's voice has finished the last part", async () => {
  const id = await startLesson();
  await Promise.all([call("draw_step", step(id, { say: "Three words now" })), drawStep(id, 2)]); // 3 words: 2 seconds
  const spoken = Date.now();
  const asking = call("ask_question", { lesson_id: id, question: "What is 2 + 2?" });
  expect(news(await poll(id, 2)).total).toBe(2);
  await Promise.all([asking, drawStep(id, 3)]);
  expect(Date.now() - spoken).toBeGreaterThan(1800);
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

test("every part is short, and every question comes after a part", () => {
  boards.forEach((b, i) => {
    if (b.question) return expect(boards[i - 1].say, b.question).toBeTruthy();
    expect(b.say!.split(" ").length, b.say).toBeLessThanOrEqual(18);
  });
  expect(boards.at(-1)!.question).toBeTruthy();
});

test("a question of its own has no drawing", async () => {
  const id = await startLesson();
  const [answer, drawing] = await Promise.all([call("ask_question", { lesson_id: id, question: "What is 2 + 2?", options: ["3", "4"] }), drawStep(id, 2)]);
  expect(drawing).toMatchObject({ blocks: [], question: "What is 2 + 2?", options: ["3", "4"] });
  expect(words(answer)).toMatch(/Only the question is there/);
});

test("every sum on the prepared boards is right", () => {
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
});

test("an address without the right key finds nothing", async () => {
  for (const path of ["/", "/mcp", "/mcp/wrong", "/mcp/test-key/more", "/report", "/report/wrong"]) {
    expect((await visit(path, { method: "POST" })).status, path).toBe(404);
  }
});

test("the report holds the lesson's log", async () => {
  const id = await startLesson();
  await poll(id, 0);
  await poll(id, 1);
  await call("board_event", { lesson_id: id, event: "answer", step: 1, detail: "7" });
  const events = await (await visit(`/report/test-key?lesson=${id}`)).json<LogLine[]>();
  expect(events.map((e) => e.type)).toEqual(["lesson_started", "step_sent", "board_connected", "step_drawn", "answer"]);
});
