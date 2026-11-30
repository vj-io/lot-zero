import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createLotzeroServer } from '@lotzero/mcp-server';
import { loadDataset } from '@/lib/server/dataset';
import { jsonError, readBodyBytes } from '@/lib/server/http';
import { rateLimit } from '@/lib/server/rate-limit';

// POST /api/mcp — lotzero-mcp over Streamable HTTP for the Crew app and other remote MCP clients (GC-R6, FX-10).
// Stateless: a fresh server and transport per request (the SDK refuses to reuse a stateless transport), JSON
// responses, seed dataset only. One JSON-RPC message per request: a batch would run many tool calls for one
// rate-limit charge (review M3).
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 1024 * 1024;

const rpcError = (status: number, code: number, message: string): Response => Response.json({ jsonrpc: '2.0', error: { code, message }, id: null }, { status });

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req, 'mcp', 60);
  if (limited) return limited;
  const body = await readBodyBytes(req, MAX_BODY_BYTES);
  if (!body.ok) return body.error === 'TOO_LARGE' ? rpcError(413, -32000, `Payload Too Large: Request body must not exceed ${MAX_BODY_BYTES} bytes`) : rpcError(400, -32700, 'Parse error: Could not read the request body');
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(new TextDecoder().decode(body.value));
  } catch {
    return rpcError(400, -32700, 'Parse error: Invalid JSON');
  }
  if (Array.isArray(parsedBody)) return rpcError(400, -32600, 'Invalid Request: JSON-RPC batches are not accepted; send one message per request');
  const server = createLotzeroServer({ getDataset: () => loadDataset().ds, exportBaseUrl: publicOrigin(req) });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY_BYTES });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req, { parsedBody });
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

/**
 * Public origin for links in tool results. Behind Render's proxy `req.url` is the internal address
 * (http://localhost:10000). Render injects RENDER_EXTERNAL_URL; LOTZERO_PUBLIC_URL overrides it elsewhere. Client
 * headers are not trusted for this.
 */
function publicOrigin(req: Request): string {
  const configured = (process.env.LOTZERO_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL)?.trim().replace(/\/+$/, '');
  return configured && /^https?:\/\/[^\s/]+$/.test(configured) ? configured : new URL(req.url).origin;
}
