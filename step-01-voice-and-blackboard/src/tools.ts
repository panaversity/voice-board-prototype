// The MCP server: the tools that Claude and the board can call.
//
// Claude sees three tools: start_lesson opens the blackboard with the first drawing on it,
// show_board shows a prepared drawing, and draw_step draws something new.
// The open board calls two more by itself: board_poll and board_event.
// Claude opens a new copy of an app for every call to a tool that has a screen, so only start_lesson has one.
// The others store the step, and the board that is already open fetches it.

import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { exports } from "cloudflare:workers";
import { z } from "zod";
import prepared from "../lesson/boards.json";
import lessonText from "../lesson/lesson.md?raw";
import { boardHtml } from "./board.ts";
import type { Drawing, Seen } from "./lessons.ts";

const BOARDS = prepared as Drawing[];
const BOARD_URI = "ui://voice-board/board.html";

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

const lessons = () => exports.Lessons.getByName("all");
const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
const problem = (value: string) => ({ ...text(value), isError: true });
const noLesson = () => problem("This lesson is not running. Call start_lesson to open a new board.");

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

const writes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

// Cloudflare runs many copies of this Worker, so we build a new server for every request and keep nothing here.
export function buildServer(): McpServer {
  const server = new McpServer({ name: "voice-board", version: "0.5.3" }, { instructions: TEACHING_RULES });

  registerAppTool(server, "start_lesson", {
    title: "Start a maths lesson on the blackboard",
    description: "Teach basic maths aloud with a blackboard: adding, taking away, multiplying and dividing. Call this at once, without asking first, when the learner wants to learn or practise maths, for example \"teach me math\", \"teach me maths\", \"help me with multiplication\" or \"start the blackboard lesson\". It opens the blackboard and returns the lesson to teach, with a lesson_id for the other tools. Call it once for each lesson.",
    inputSchema: z.object({}),
    annotations: writes,
    _meta: { ui: { resourceUri: BOARD_URI } },
  }, async () => {
    const id = await lessons().start(BOARDS[0]);
    // The board reads the lesson_id from this first line.
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with board 1 on it. It does not open when the learner started by voice. If they did, first ask whether they can see it. Otherwise explain board 1 aloud.\n\n${TEACHING_RULES}\n\nPrepared boards:\n${boardList}\n\n---\n\n${lessonText}`);
  });

  server.registerTool("show_board", {
    title: "Show the next board",
    description: "Show a prepared board on the blackboard that is already open. This is the fast way to move on. Call it before you explain the idea aloud.",
    inputSchema: z.object({ lesson_id: z.string(), board: z.number().int().min(1).max(BOARDS.length) }),
    annotations: writes,
  }, async ({ lesson_id, board }) => tellClaude(await lessons().show(lesson_id, BOARDS[board - 1], "prepared")));

  server.registerTool("draw_step", {
    title: "Draw on the blackboard",
    description: "Draw something new on the blackboard that is already open, when no prepared board fits. Call it before you explain the idea aloud.",
    inputSchema: z.object({
      lesson_id: z.string(),
      title: z.string().max(80).describe("A few words, shown at the top of the board."),
      keep: z.boolean().default(false).describe("true adds to the drawing on the board. false wipes the board first."),
      blocks: z.array(block).max(3).default([]).describe("What to draw, from top to bottom. May be empty when you only change the highlight."),
      highlight: z.string().max(80).optional().describe("The exact text of one box or bullet to light up."),
      question: z.string().max(160).optional().describe("The question you will ask aloud."),
      options: z.array(z.string().max(60)).max(4).optional().describe("Answers the learner may tap."),
    }),
    annotations: writes,
  }, async ({ lesson_id, ...drawing }) => {
    if (!drawing.blocks.length && !(drawing.keep && drawing.highlight)) {
      return problem("Nothing to draw. Send at least one block, or keep: true with a highlight.");
    }
    return tellClaude(await lessons().show(lesson_id, drawing, "new"));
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
