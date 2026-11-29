import { describe, expect, it } from 'vitest';
import { anthropicModel, CREW_MODEL, modelFromEnv } from './model';

type Captured = { url: string; init: RequestInit };
const stubFetch = (status: number, body: unknown, seen: Captured[] = []) =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), init: init ?? {} });
    return Response.json(body, { status });
  }) as unknown as typeof fetch;

describe('Ghost Crew model access', () => {
  it('GC-2: no ANTHROPIC_API_KEY means template mode', () => {
    expect(modelFromEnv({})).toBeUndefined();
    expect(modelFromEnv({ ANTHROPIC_API_KEY: '  ' })).toBeUndefined();
    expect(modelFromEnv({ ANTHROPIC_API_KEY: 'k' })?.id).toBe(CREW_MODEL);
  });

  it('GC-2: sends a Messages API request and returns the text and the model that answered', async () => {
    const seen: Captured[] = [];
    const m = anthropicModel('test-key', stubFetch(200, { model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: ' Narrative. ' }] }, seen));
    expect(await m.complete('system prompt', 'facts')).toEqual({ text: 'Narrative.', model: 'claude-opus-5-5' });
    const [call] = seen;
    expect(call?.url).toBe('https://api.anthropic.com/v1/messages');
    const headers = call?.init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('test-key');
    expect(headers['anthropic-version']).toBe('2026-10-21');
    const body = JSON.parse(String(call?.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ model: CREW_MODEL, system: 'system prompt', messages: [{ role: 'user', content: 'facts' }], fallbacks: 'default' });
    expect(body).not.toHaveProperty('temperature');
  });

  it('GC-R4.2: refusals, HTTP errors and empty answers throw', async () => {
    await expect(anthropicModel('k', stubFetch(200, { model: 'm', stop_reason: 'refusal', content: [] })).complete('s', 'p')).rejects.toThrow(/declined/);
    await expect(anthropicModel('k', stubFetch(429, { error: { type: 'rate_limit_error', message: 'slow down' } })).complete('s', 'p')).rejects.toThrow('Model API answered HTTP 429: slow down');
    await expect(anthropicModel('k', stubFetch(200, { model: 'm', stop_reason: 'end_turn', content: [] })).complete('s', 'p')).rejects.toThrow(/no text/);
    await expect(anthropicModel('k', stubFetch(200, { model: 'm', stop_reason: 'max_tokens', content: [{ type: 'text', text: 'cut' }] })).complete('s', 'p')).rejects.toThrow(/out of output tokens/);
    await expect(anthropicModel('k', stubFetch(200, { unexpected: true })).complete('s', 'p')).rejects.toThrow(/expected shape/);
  });
});
