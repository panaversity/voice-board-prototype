// The memory of the project. One Durable Object holds every lesson, so that a call from Claude
// and a call from the board always meet in the same place, whichever copy of the Worker answers.

import { DurableObject } from "cloudflare:workers";

export type Block = {
  type: "text" | "bullets" | "boxes" | "code" | "table" | "dots";
  text?: string;
  items?: string[];
  connect?: "none" | "arrows" | "loop";
  rows?: string[][];
  groups?: number[];
  sign?: string;
  crossed?: number;
};
export type Drawing = { title: string; blocks: Block[]; keep?: boolean; highlight?: string; question?: string; options?: string[] };
export type Seen = { step: number; drawn: boolean; onScreen: boolean | null; silentSeconds: number | null; answers: string[] };
export type LogLine = { at: string; lesson: string; type: string; [detail: string]: unknown };

// What we keep in storage for one lesson.
type Lesson = { id: string; started: number; steps: Drawing[]; drawn: number; answers: string[] };
// What we only need while the board is open.
type Live = { lesson: Lesson; lastSeen: number; onScreen: boolean | null; waiting: Set<() => void>; voiceBusyUntil: number };

const DRAW_WAIT_MS = 4000;
const KEEP_DAYS = 30;

export class Lessons extends DurableObject {
  private live = new Map<string, Live>();
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS lessons (id TEXT PRIMARY KEY, started INTEGER, state TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS events (n INTEGER PRIMARY KEY, lesson TEXT, line TEXT)`);
  }

  // Starts a lesson with its first drawing already on the board.
  start(first: Drawing): string {
    const old = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
    this.sql.exec(`DELETE FROM events WHERE lesson IN (SELECT id FROM lessons WHERE started < ?)`, old);
    this.sql.exec(`DELETE FROM lessons WHERE started < ?`, old);

    const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
    const lesson: Lesson = { id, started: Date.now(), steps: [first], drawn: 0, answers: [] };
    this.save(lesson);
    this.log(id, "lesson_started");
    this.log(id, "step_sent", { step: 1, kind: "prepared", title: first.title });
    return id;
  }

  // Waits until Claude's voice has finished the last part, adds a drawing, waits until the board has drawn it,
  // and says what the learner can see. `speaking` is how many seconds Claude will talk about this drawing.
  async show(id: string, drawing: Drawing, kind: "prepared" | "new", speaking: number): Promise<Seen | null> {
    const live = this.open(id);
    if (!live) return null;
    const { lesson } = live;
    const held = Math.max(0, live.voiceBusyUntil - Date.now());
    if (held) await new Promise((resolve) => setTimeout(resolve, held));
    const sent = Date.now();
    const step = lesson.steps.push(drawing);
    this.save(lesson);
    this.log(id, "step_sent", { step, kind, title: drawing.question ?? drawing.title, waited_for_voice_ms: held });

    const drawn = await this.untilDrawn(live, step);
    this.log(id, drawn ? "step_drawn" : "step_not_confirmed", { step, waited_ms: Date.now() - sent, on_screen: live.onScreen });
    live.voiceBusyUntil = speaking ? Date.now() + speaking * 1000 : 0;
    const answers = lesson.answers.splice(0);
    this.save(lesson);
    const silentSeconds = live.lastSeen ? Math.round((Date.now() - live.lastSeen) / 1000) : null;
    return { step, drawn, onScreen: live.onScreen, silentSeconds, answers };
  }

  // The board calls this every second. `have` is the number of steps it has drawn.
  poll(id: string, have: number, onScreen: boolean): { steps: Drawing[]; total: number } | null {
    const live = this.open(id);
    if (!live) return null;
    const { lesson } = live;
    const now = Date.now();
    const gap = live.lastSeen ? now - live.lastSeen : 0;
    if (!live.lastSeen) this.log(id, "board_connected", { on_screen: onScreen });
    else if (gap > 5000) this.log(id, "board_was_silent", { seconds: Math.round(gap / 1000) });
    if (live.onScreen !== null && live.onScreen !== onScreen) this.log(id, onScreen ? "board_in_view" : "board_out_of_view");
    live.lastSeen = now;
    live.onScreen = onScreen;

    const drawn = Math.max(lesson.drawn, Math.min(have, lesson.steps.length));
    if (drawn !== lesson.drawn) {
      if (lesson.drawn === 0) this.log(id, "step_drawn", { step: 1, waited_ms: now - lesson.started, on_screen: onScreen });
      lesson.drawn = drawn;
      this.save(lesson);
      for (const check of [...live.waiting]) check();
    }
    return { steps: lesson.steps.slice(have), total: lesson.steps.length };
  }

  // The learner tapped an answer.
  answer(id: string, detail: string, step?: number): boolean {
    const live = this.open(id);
    if (!live) return false;
    live.lesson.answers.push(`The learner tapped "${detail}" on step ${step}.`);
    this.save(live.lesson);
    this.log(id, "answer", { step, detail });
    return true;
  }

  // The log of one lesson, or of the newest one.
  report(id?: string): LogLine[] {
    id ??= this.sql.exec<{ id: string }>(`SELECT id FROM lessons ORDER BY started DESC LIMIT 1`).toArray()[0]?.id;
    const rows = this.sql.exec<{ line: string }>(`SELECT line FROM events WHERE lesson = ? ORDER BY n`, id ?? "").toArray();
    return rows.map((row) => JSON.parse(row.line) as LogLine);
  }

  private untilDrawn(live: Live, step: number): Promise<boolean> {
    return new Promise((resolve) => {
      const finish = (drawn: boolean) => { clearTimeout(timer); live.waiting.delete(check); resolve(drawn); };
      const check = () => { if (live.lesson.drawn >= step) finish(true); };
      const timer = setTimeout(() => finish(false), DRAW_WAIT_MS);
      live.waiting.add(check);
      check();
    });
  }

  // Cloudflare may restart this object at any time, so a lesson that is not in memory comes back from storage.
  private open(id: string): Live | undefined {
    const known = this.live.get(id);
    if (known) return known;
    const [row] = this.sql.exec<{ state: string }>(`SELECT state FROM lessons WHERE id = ?`, id).toArray();
    if (!row) return undefined;
    const live: Live = { lesson: JSON.parse(row.state) as Lesson, lastSeen: 0, onScreen: null, waiting: new Set(), voiceBusyUntil: 0 };
    this.live.set(id, live);
    return live;
  }

  private save(lesson: Lesson): void {
    this.sql.exec(`INSERT OR REPLACE INTO lessons (id, started, state) VALUES (?, ?, ?)`, lesson.id, lesson.started, JSON.stringify(lesson));
  }

  private log(lesson: string, type: string, detail: Record<string, unknown> = {}): void {
    const line: LogLine = { at: new Date().toISOString(), lesson, type, ...detail };
    this.sql.exec(`INSERT INTO events (lesson, line) VALUES (?, ?)`, lesson, JSON.stringify(line));
  }
}
