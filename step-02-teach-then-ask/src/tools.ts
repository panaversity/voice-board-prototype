// The MCP server: the tools that Claude and the board can call.
//
// Claude sees four tools: start_lesson opens the blackboard with a welcome on it,
// show_board shows a prepared board, draw_step draws something new, and ask_question asks something new.
// The board teaches or asks, never both. In voice mode, Claude can't change the board while it speaks,
// so one call carries the drawing and its question, and the board itself moves from one to the other.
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
import type { Block, Drawing, Seen } from "./lessons.ts";

// A board teaches one short part, and `say` is what the teacher says about it. Or it only asks a question.
type Board = { title?: string; blocks?: Block[]; say?: string; question?: string; options?: string[] };
const BOARDS = prepared as Board[];
const WELCOME: Drawing = { title: "Let's learn maths", blocks: [{ type: "bullets", items: ["Turn on voice mode.", "Say \"Start teaching.\""] }] };
// A calm voice says about 3 words in a second, and needs a moment to start.
const speakingSeconds = (words: string) => words.trim().split(/\s+/).length / 3 + 1;
const PRAISE = "Yes, that is right.";
const BOARD_URI = "ui://voice-board/board.html";

const TEACHING_RULES = `You are teaching aloud, with a blackboard.
- When the learner asks to learn or practise maths, call start_lesson before you say anything else, unless a lesson with an open board is already running.
- After start_lesson, don't teach yet. Say only that the board is open, and that the learner can turn on voice mode and say "start teaching". When they are ready, call show_board with board 1.
- Never say that the board is up when a tool says it has not opened, or when the learner cannot see it. Say this once: turn voice mode off, type "teach me math", wait for the board, and then turn voice on again. When they type it, call start_lesson again.
- The lesson is cut into short parts, and every part has its own board. Call show_board, say the words that come back with it, and then call show_board for the next board, all in the same turn. Go on like this until a board asks a question.
- Never stop between two parts, and never ask whether the learner is ready. If you stop, the lesson stands still until the learner says something.
- Never say anything about a part before its board is up. Say the words that come with the board, and add nothing.
- Call for the next board as soon as you have written the words. The tool waits until your voice has finished, so the call may take some seconds. Never call two tools at the same time.
- When a board asks a question, ask it aloud, and then stop and wait for the answer. When the answer is right, call show_board for the next board before you say anything.
- Use draw_step and ask_question only when no prepared board fits, such as for extra practice or after a wrong answer.
- Work out every answer yourself before you say that the learner is right or wrong.
- After a wrong answer, don't give the right one. Call draw_step with the sum as dots, without the answer and without say. Then ask the learner to count, and wait.
- Say sums in words, such as "three plus two is five". Use things from the learner's own life once they have told you about it.
- Teach in English, aloud and on the board. Change language only when the learner asks for another one. An accent or a single foreign word is not a request.
- You already have the whole lesson. Teach only adding, taking away, multiplying and sharing with whole numbers, and say so when a question goes beyond them.
- After the last board, offer more practice, one sum at a time.`;

// Where each idea begins: the first board, and every board after a question.
const ideaList = BOARDS.flatMap((b, i) => (i === 0 || BOARDS[i - 1].question ? [`Board ${i + 1}: ${b.title}`] : [])).join("\n");

const lessons = () => exports.Lessons.getByName("all");
const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });
const problem = (value: string) => ({ ...text(value), isError: true });
const noLesson = () => problem("This lesson is not running. Call start_lesson to open a new board.");

// Tells Claude what the learner can see, and what to do about it.
function tellClaude(seen: Seen | null, next: string) {
  if (!seen) return noLesson();
  const { step, drawn, onScreen, silentSeconds, answers } = seen;
  const taps = answers.length ? ` ${answers.join(" ")}` : "";
  if (drawn && onScreen !== false) return text(`Step ${step} is on the board. ${next}${taps}`);
  if (drawn) return text(`Step ${step} is drawn, but the board is out of the learner's view. Ask them to scroll to it or open it.${taps}`);
  if (silentSeconds === null) {
    return text(`The board has not confirmed step ${step}. It has never answered, so it probably never opened. This happens when the lesson was started by voice. Tell the learner to turn voice mode off, type "teach me math", wait for the board, and then turn voice on again. If they prefer to go on without it, explain in words.${taps}`);
  }
  return text(`The board has not confirmed step ${step}. It last answered ${silentSeconds} seconds ago. Explain the idea in words, without pointing at the board, and ask the learner whether they can see it.${taps}`);
}

const ASK_NOW = "Only the question is there. Ask it aloud now, then stop and wait for the answer.";

// What Claude does with a prepared board. It gets the words of one part at a time, so it can't run ahead of the board.
function nextAction(number: number, say?: string): string {
  if (say) return `Say exactly this now: "${say}"\nThen, in the same turn, call show_board with board ${number + 1}. Don't stop and don't wait for the learner.`;
  const after = number < BOARDS.length ? `When it is right, call show_board with board ${number + 1}.` : "This was the last board. When it is right, offer more practice.";
  return `Only the question is there. Ask it aloud now: "${BOARDS[number - 1].question}"\nThen stop and wait for the answer. ${after}`;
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
  const server = new McpServer({ name: "voice-board", version: "0.8.0" }, { instructions: TEACHING_RULES });

  registerAppTool(server, "start_lesson", {
    title: "Start a maths lesson on the blackboard",
    description: "Teach basic maths aloud with a blackboard: adding, taking away, multiplying and dividing. Call this at once, without asking first, when the learner wants to learn or practise maths, for example \"teach me math\", \"teach me maths\", \"help me with multiplication\" or \"start the blackboard lesson\". It opens the blackboard and returns the lesson to teach, with a lesson_id for the other tools. Call it once for each lesson.",
    inputSchema: z.object({}),
    annotations: writes,
    _meta: { ui: { resourceUri: BOARD_URI } },
  }, async () => {
    const id = await lessons().start(WELCOME);
    // The board reads the lesson_id from this first line.
    return text(`lesson_id: ${id}\n\nThe blackboard is opening with a welcome on it. Don't teach yet. Say in one sentence that the learner can turn on voice mode and say \"start teaching\". If they are already speaking to you, or say that they are ready, call show_board with board 1.\n\n${TEACHING_RULES}\n\nWhere each idea begins:\n${ideaList}\n\n---\n\n${lessonText}`);
  });

  server.registerTool("show_board", {
    title: "Show the next board",
    description: "Show a prepared board on the blackboard that is already open. Each board is one short part of the lesson, or a question. The answer brings the words to say. If your voice is still busy with the last part, the board waits for it.",
    inputSchema: z.object({ lesson_id: z.string(), board: z.number().int().min(1).max(BOARDS.length) }),
    annotations: writes,
  }, async ({ lesson_id, board }) => {
    const { say, title = "Your turn", blocks = [], ...asked } = BOARDS[board - 1];
    const afterAnswer = board > 1 && BOARDS[board - 2].question;
    const words = say && afterAnswer ? `${PRAISE} ${say}` : say;
    const seen = await lessons().show(lesson_id, { title, blocks, ...asked }, "prepared", words ? speakingSeconds(words) : 0);
    return tellClaude(seen, nextAction(board, words));
  });

  server.registerTool("draw_step", {
    title: "Draw on the blackboard",
    description: "Draw something new on the blackboard that is already open, when no prepared board fits. Call it before you talk about the drawing. The drawing stays up until the next board.",
    inputSchema: z.object({
      lesson_id: z.string(),
      title: z.string().max(80).describe("A few words, shown at the top of the board."),
      keep: z.boolean().default(false).describe("true adds to the drawing on the board. false wipes the board first."),
      blocks: z.array(block).max(3).default([]).describe("What to draw, from top to bottom. May be empty when you only change the highlight."),
      highlight: z.string().max(80).optional().describe("The exact text of one box or bullet to light up."),
      say: z.string().max(400).optional().describe("The words you will say about the drawing, when another board follows in the same turn. The next board waits for them. Leave it out when you wait for the learner."),
    }),
    annotations: writes,
  }, async ({ lesson_id, say, ...drawing }) => {
    if (!drawing.blocks.length && !(drawing.keep && drawing.highlight)) {
      return problem("Nothing to draw. Send at least one block, or keep: true with a highlight.");
    }
    const next = say ? "Say your words now. Then call the next tool in the same turn." : "Now talk about it aloud. The drawing stays up while you wait for the learner.";
    return tellClaude(await lessons().show(lesson_id, drawing, "new", say ? speakingSeconds(say) : 0), next);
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
  }, async ({ lesson_id, ...asked }) => tellClaude(await lessons().show(lesson_id, { title: "Your turn", blocks: [], ...asked }, "new", 0), ASK_NOW));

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
      event: z.literal("answer"),
      step: z.number().int().optional(),
      detail: z.string().max(400),
    }),
    annotations: writes,
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ lesson_id, step, detail }) => (await lessons().answer(lesson_id, detail, step)) ? text("ok") : noLesson());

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
