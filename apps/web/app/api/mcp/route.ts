import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createLotzeroServer } from '@lotzero/mcp-server';
import { loadDataset } from '@/lib/server/dataset';
import { jsonError } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// POST /api/mcp — lotzero-mcp over Streamable HTTP for the Crew app and other remote MCP clients (GC-R6, FX-10).
// Stateless: a fresh server and transport per request (the SDK refuses to reuse a stateless transport), JSON
// responses, seed dataset only.
export const runtime = 'nodejs';

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'mcp', 60);
  if (limited) return limited;
  const server = createLotzeroServer({ getDataset: () => loadDataset().ds, exportBaseUrl: new URL(req.url).origin });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}

/** Stateless server: no standalone SSE stream and no sessions to end. MCP clients treat 405 as "not offered". */
function notAllowed(): Response {
  const res = jsonError(405, 'METHOD_NOT_ALLOWED', 'This MCP endpoint is stateless; send JSON-RPC with POST');
  res.headers.set('Allow', 'POST');
  return res;
}
export const GET = notAllowed;
export const DELETE = notAllowed;
