// Prints what happened in the last test lesson, or in the lesson whose id you pass.

import { key, site } from "./address.mjs";

const wanted = process.argv[2];
const answer = await fetch(`${site}/report/${key}${wanted ? `?lesson=${encodeURIComponent(wanted)}` : ""}`);
if (!answer.ok) {
  console.log(`The prototype answered ${answer.status}. Has it been deployed with this key?`);
  process.exit(1);
}
const events = await answer.json();
if (!events.length) {
  console.log(wanted ? `No lesson ${wanted}.` : "No test lessons yet.");
  process.exit(1);
}
const of = (type) => events.filter((e) => e.type === type);
const start = Date.parse(events[0].at);
const sent = of("step_sent"), drawn = of("step_drawn"), missed = of("step_not_confirmed"), silent = of("board_was_silent");

console.log(`Lesson ${events[0].lesson}, started ${new Date(start).toLocaleString()}\n`);
for (const { at, type, lesson, ...data } of events) {
  const seconds = ((Date.parse(at) - start) / 1000).toFixed(1).padStart(7);
  console.log(`${seconds}s  ${type.padEnd(20)} ${Object.entries(data).filter(([, v]) => v !== null).map(([k, v]) => `${k}=${v}`).join("  ")}`);
}

console.log("\nSummary");
console.log(`  Board opened:            ${of("board_connected").length ? "yes" : "NO"}`);
console.log(`  Steps Claude sent:       ${sent.length}`);
console.log(`  Steps the board drew:    ${drawn.length}${missed.length ? `  (${missed.length} not confirmed in time)` : ""}`);
if (drawn.length) {
  const waits = drawn.map((e) => e.waited_ms).sort((a, b) => a - b);
  console.log(`  Time to draw a step:     ${waits[0]} to ${waits.at(-1)} ms`);
}
const asked = of("question_shown").map((e) => [e.step, drawn.find((d) => d.step === e.step)]).filter(([, d]) => d);
if (asked.length) console.log(`  Drawing to question:     ${asked.map(([step, d]) => `${((Date.parse(of("question_shown").find((e) => e.step === step).at) - Date.parse(d.at)) / 1000).toFixed(0)}s`).join(", ")}`);
console.log("  From one drawing to Claude's next call (explaining, your answer and thinking together):");
for (const e of drawn) {
  const next = sent.find((s) => s.step === e.step + 1);
  if (next) console.log(`    step ${e.step} to ${next.step}:  ${((Date.parse(next.at) - Date.parse(e.at)) / 1000).toFixed(0)}s, then a ${next.kind} board`);
}
console.log(`  Board went silent:       ${silent.length ? silent.map((e) => `${e.seconds}s`).join(", ") : "never for more than 5s between two checks"}`);
console.log(`  Board left the view:     ${of("board_out_of_view").length} time(s)`);
console.log("\nThe server cannot see approval prompts, or whether voice mode was on. Note those yourself.");
