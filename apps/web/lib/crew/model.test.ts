import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { anthropicModel, CREW_MODEL, modelFromEnv, takeModelCall, type BetaMessagesApi } from './model';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.Messages.BetaMessage;

/** A stub `client.beta.messages`: records params, answers with a canned message or throws. No network. */
function stub(answer: Partial<Message> | Error, seen: Params[] = []): BetaMessagesApi {
  return {
    async create(params) {
      seen.push(params);
      if (answer instanceof Error) throw answer;
      return { id: 'msg_test', type: 'message', role: 'assistant', model: CREW_MODEL, stop_reason: 'end_turn', content: [], ...answer } as Message;
    },
  };
}

describe('Ghost Crew model access (official SDK)', () => {
  it('GC-2: no ANTHROPIC_API_KEY means template mode', () => {
    expect(modelFromEnv({})).toBeUndefined();
    expect(modelFromEnv({ ANTHROPIC_API_KEY: '  ' })).toBeUndefined();
    expect(modelFromEnv({ ANTHROPIC_API_KEY: 'k' })?.id).toBe(CREW_MODEL);
  });

  it('GC-2: sends a beta Messages request with server-side fallbacks and returns text plus the model that answered', async () => {
    const seen: Params[] = [];
    const m = anthropicModel(stub({ model: 'claude-fallback-served', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: ' Narrative. ', citations: null }] as Message['content'] }, seen));
    expect(await m.complete('system prompt', 'facts')).toEqual({ text: 'Narrative.', model: 'claude-fallback-served' });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual({
      model: CREW_MODEL,
      max_tokens: 600, // review M5
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: 'system prompt',
      messages: [{ role: 'user', content: 'facts' }],
    });
  });

  it('GC-R4.2: a refusal is checked before content and throws, as do max_tokens and empty answers', async () => {
    await expect(anthropicModel(stub({ stop_reason: 'refusal', content: [{ type: 'text', text: 'partial', citations: null }] as Message['content'] })).complete('s', 'p')).rejects.toThrow(/declined/);
    await expect(anthropicModel(stub({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'cut', citations: null }] as Message['content'] })).complete('s', 'p')).rejects.toThrow(/out of output tokens/);
    await expect(anthropicModel(stub({ content: [] })).complete('s', 'p')).rejects.toThrow(/no text/);
  });

  it('GC-R4.2: typed SDK errors become readable messages; anything else passes through', async () => {
    const headers = new Headers();
    await expect(anthropicModel(stub(new Anthropic.RateLimitError(429, { type: 'error' }, 'slow down', headers))).complete('s', 'p')).rejects.toThrow('The model API is rate-limiting requests; try again shortly');
    await expect(anthropicModel(stub(new Anthropic.APIConnectionTimeoutError())).complete('s', 'p')).rejects.toThrow('Could not reach the model API');
    await expect(anthropicModel(stub(new Anthropic.AuthenticationError(401, { type: 'error' }, 'invalid x-api-key', headers))).complete('s', 'p')).rejects.toThrow(/^Model API answered HTTP 401: /);
    const bug = new TypeError('bug in the caller');
    await expect(anthropicModel(stub(bug)).complete('s', 'p')).rejects.toBe(bug);
  });

  it('review M5: the abort signal reaches the SDK request', async () => {
    const options: unknown[] = [];
    const api: BetaMessagesApi = {
      async create(_params, o) {
        options.push(o);
        return { id: 'msg_test', type: 'message', role: 'assistant', model: CREW_MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok', citations: null }] } as unknown as Message;
      },
    };
    const ctl = new AbortController();
    await anthropicModel(api).complete('s', 'p', ctl.signal);
    expect(options).toEqual([{ signal: ctl.signal }]);
  });

  it('review M5: the daily model budget (LOTZERO_MODEL_DAILY_CAP) runs out and resets the next UTC day', () => {
    const day1 = Date.parse('2031-01-01T10:00:00Z');
    const env = { LOTZERO_MODEL_DAILY_CAP: '2' };
    expect([takeModelCall(env, day1), takeModelCall(env, day1 + 1), takeModelCall(env, day1 + 2)]).toEqual([true, true, false]);
    expect(takeModelCall(env, day1 + 86_400_000)).toBe(true);
    const day3 = day1 + 2 * 86_400_000;
    const granted = Array.from({ length: 201 }, () => takeModelCall({ LOTZERO_MODEL_DAILY_CAP: 'lots' }, day3)).filter(Boolean).length;
    expect(granted).toBe(200); // invalid or unset: the default 200
  });
});
