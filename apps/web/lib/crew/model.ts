import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

// Model access for the Ghost Crew narratives (GC-2). With ANTHROPIC_API_KEY set, text comes from Claude through the
// official SDK; without it the agents fill deterministic templates and the run is labelled TEMPLATE_LABEL on screen
// (CONTRACT decision 6).

export const TEMPLATE_LABEL = 'template (no model key configured)';
export const CREW_MODEL = 'claude-opus-5-5';
const TIMEOUT_MS = 45_000;
/** A 3–5 sentence narrative or a short draft; also bounds the cost of one call (review M5). */
export const MAX_OUTPUT_TOKENS = 600;

export interface Completion {
  text: string;
  /** the model that actually answered (a server-side fallback may differ from the one requested) */
  model: string;
}

export interface CrewModel {
  id: string;
  /** `signal` aborts the request (the client went away) */
  complete(system: string, prompt: string, signal?: AbortSignal): Promise<Completion>;
}

/** The slice of the SDK client the crew uses — `client.beta.messages` in production, a stub in tests. */
export interface BetaMessagesApi {
  create(params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, options?: { signal?: AbortSignal }): Promise<Anthropic.Beta.Messages.BetaMessage>;
}

export function anthropicModel(messages: BetaMessagesApi): CrewModel {
  return {
    id: CREW_MODEL,
    async complete(system, prompt, signal) {
      let msg: Anthropic.Beta.Messages.BetaMessage;
      try {
        msg = await messages.create(
          {
            model: CREW_MODEL,
            max_tokens: MAX_OUTPUT_TOKENS,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            // short, fact-bound prose: low effort keeps the stream quick
            output_config: { effort: 'low' },
            system,
            messages: [{ role: 'user', content: prompt }],
          },
          signal ? { signal } : undefined,
        );
      } catch (e) {
        if (e instanceof Anthropic.RateLimitError) throw new Error('The model API is rate-limiting requests; try again shortly');
        if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the model API');
        if (e instanceof Anthropic.APIError) throw new Error(`Model API answered HTTP ${e.status ?? '?'}: ${e.message}`);
        throw e;
      }
      if (msg.stop_reason === 'refusal') throw new Error('The model declined to write this text');
      if (msg.stop_reason === 'max_tokens') throw new Error('The model ran out of output tokens');
      const text = msg.content
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('')
        .trim();
      if (!text) throw new Error('The model returned no text');
      return { text, model: msg.model };
    },
  };
}

/** The configured model, or undefined (template mode) when ANTHROPIC_API_KEY is not set. */
export function modelFromEnv(env: Record<string, string | undefined> = process.env): CrewModel | undefined {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  // ponytail: one retry keeps a stuck model call from holding the SSE stream for minutes; raise if 429s are common
  return apiKey ? anthropicModel(new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 1 }).beta.messages) : undefined;
}

/** The `done` label part for an agent whose text fell back to its template because the budget below was spent. */
export const BUDGET_REASON = 'daily model budget reached';
const DEFAULT_DAILY_CAP = 200;
// ponytail: per-instance in-memory counter, reset at UTC midnight; a shared store if the cap must hold across instances.
let budgetDay = '';
let budgetUsed = 0;

/** Takes one call from this instance's daily model budget (LOTZERO_MODEL_DAILY_CAP, default 200); false once spent. */
export function takeModelCall(env: Record<string, string | undefined> = process.env, now = Date.now()): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  if (day !== budgetDay) {
    budgetDay = day;
    budgetUsed = 0;
  }
  const n = Number.parseInt(env.LOTZERO_MODEL_DAILY_CAP ?? '', 10);
  const cap = Number.isFinite(n) && n >= 0 ? n : DEFAULT_DAILY_CAP;
  if (budgetUsed >= cap) return false;
  budgetUsed += 1;
  return true;
}
