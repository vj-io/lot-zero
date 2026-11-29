// POST /api/demo/reset — sessions are client-held (localStorage), so there is nothing to delete
// server-side; the endpoint stays for the API contract and the client clears its own session.
export const runtime = 'nodejs';

export async function POST(): Promise<Response> {
  return new Response(null, { status: 204 });
}
