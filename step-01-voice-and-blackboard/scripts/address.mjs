// Prints your address for Claude. It holds the key, so don't share it.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const siteFile = new URL("../../.site", import.meta.url); // written by deploy.mjs
if (!process.env.SITE && !existsSync(siteFile)) {
  console.log("You have no address yet. Run: npm run deploy");
  process.exit(1);
}
export const site = process.env.SITE ?? readFileSync(siteFile, "utf8").trim();
export const key = readFileSync(new URL("../../.dev.vars", import.meta.url), "utf8").match(/^CONNECTOR_KEY=(.+)$/m)[1].trim();

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`${site}/mcp/${key}`);
