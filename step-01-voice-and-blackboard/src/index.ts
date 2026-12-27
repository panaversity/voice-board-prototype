// The front door. It checks the key in the address, then hands the request to the MCP server.

import { createMcpHandler } from "agents/mcp/server";
import { env, exports } from "cloudflare:workers";
import { buildServer } from "./tools.ts";

export { Lessons } from "./lessons.ts";

const mcp = createMcpHandler(buildServer, { route: `/mcp/${env.CONNECTOR_KEY}` });

export default {
  async fetch(request, env, ctx) {
    const { pathname, searchParams } = new URL(request.url);
    // There is no sign-in yet, so the key in the address is the only lock.
    if (env.CONNECTOR_KEY && pathname === `/mcp/${env.CONNECTOR_KEY}`) return mcp(request, env, ctx);
    if (env.CONNECTOR_KEY && pathname === `/report/${env.CONNECTOR_KEY}`) {
      return Response.json(await exports.Lessons.getByName("all").report(searchParams.get("lesson") ?? undefined));
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
