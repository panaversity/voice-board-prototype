// Puts the MCP Apps client inside board.html.
// The board runs in a sandbox that blocks other websites, so it can't load the client from anywhere.

import client from "@modelcontextprotocol/ext-apps/app-with-deps?raw";
import page from "./board.html?raw";

// The client is a module that ends in "export { a as App, ... }". Inside a page we need plain names instead.
const inlined = client.replace(/export\s*\{([^}]+)\};?\s*$/, (_, names: string) => {
  const pairs = names.split(",").map((pair) => {
    const [local, exported] = pair.split(" as ").map((name) => name.trim());
    return `${exported ?? local}:${local}`;
  });
  return `globalThis.ExtApps={${pairs.join(",")}};`;
});

export const boardHtml = page.replace("/*__EXT_APPS__*/", () => inlined);
