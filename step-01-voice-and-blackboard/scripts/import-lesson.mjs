// Makes lesson.md from one book page and the bootcamp step that uses it.
// You only need this to change the lesson: lesson/lesson.md is already there.
// Both repositories are read from the folder that holds this repository. Nothing in them is changed.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repos = process.argv[2] ?? join(here, "..", "..", "..");
const bookPath = "building-ai-workers/connectors-and-mcp/mcp-in-one-picture";
const stepPath = "step-01-hello-world";
// The tutor stays out of the practice questions, so only these parts of the step are taken.
const STEP_PARTS = ["Why this step matters", "What you will build", "Key concepts"];

const plain = (md) => md
  .replace(/^!\[.*\]\(.*\)\n*/gm, "")
  .replace(/^\*Figure .*\*\n*/gm, "")
  .replace(/^\*\*Next\.\*\*.*\n*/gm, "")
  .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

const page = readFileSync(join(repos, "agentfactory-v2", "knowledge", `${bookPath}.md`), "utf8");
const [, front, body] = page.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const title = front.match(/^title: "(.*)"$/m)[1];

const step = readFileSync(join(repos, "learn-mcp", stepPath, "README.md"), "utf8");
const parts = STEP_PARTS.map((name) => {
  const part = step.split(/^## /m).find((p) => p.startsWith(`${name}\n`));
  if (!part) throw new Error(`The bootcamp step has no "${name}" section.`);
  return `### ${plain(part)}`;
});

writeFileSync(join(here, "..", "lesson", "lesson.md"), `# Book lesson: ${title}

Source: https://agentfactory.panaversity.org/${bookPath}/

${plain(body)}

# Bootcamp step: ${step.match(/^# (.*)$/m)[1]}

Source: https://github.com/panaversity/learn-mcp/tree/main/${stepPath}

${parts.join("\n\n")}
`);
console.log("Wrote lesson/lesson.md");
