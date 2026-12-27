// Puts this step on your Cloudflare account, remembers its address, and prints the address for Claude.

import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const deploy = spawn("cf", ["deploy", "--secrets-file", ".dev.vars"], { stdio: ["inherit", "pipe", "pipe"], shell: process.platform === "win32" });
let output = "";
deploy.stdout.on("data", (chunk) => { output += chunk; process.stdout.write(chunk); });
deploy.stderr.on("data", (chunk) => { output += chunk; process.stderr.write(chunk); }); // cf prints the address here
const code = await new Promise((resolve) => deploy.on("close", resolve));
if (code !== 0) process.exit(code ?? 1);

const site = output.match(/https:\/\/voice-board\.[\w-]+\.workers\.dev/)?.[0];
if (!site) throw new Error("The deploy worked, but I could not find your address in its output.");
writeFileSync(new URL("../../.site", import.meta.url), `${site}\n`);

const { key } = await import("./address.mjs");
console.log(`\nReady. Add this address to Claude as a custom connector, and don't share it:\n\n  ${site}/mcp/${key}\n`);
