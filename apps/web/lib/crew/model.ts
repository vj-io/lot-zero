import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

// Model access for the Ghost Crew narratives (GC-2). With ANTHROPIC_API_KEY set, text comes from Claude through the
// official SDK; without it the agents fill deterministic templates and the run is labelled TEMPLATE_LABEL on screen
// (CONTRACT decision 6).

export const TEMPLATE_LABEL = 'template (no model key configured)';
export const CREW_MODEL = 'claude-opus-5-5';
const TIMEOUT_MS = 45_000;

export interface Completion {
  text: string;
  /** the model that actually answered (a server-side fallback may differ from the one requested) */
  model: string;
}

export interface CrewModel {
  id: string;
  complete(system: string, prompt: string): Promise<Completion>;
}

/** The slice of the SDK client the crew uses — `client.beta.messages` in production, a stub in tests. */
export interface BetaMessagesApi {
  create(params: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming): Promise<Anthropic.Beta.Messages.BetaMessage>;
}

export function anthropicModel(messages: BetaMessagesApi): CrewModel {
  return {
    id: CREW_MODEL,
    async complete(system, prompt) {
      let msg: Anthropic.Beta.Messages.BetaMessage;
      try {
        msg = await messages.create({
          model: CREW_MODEL,
          max_tokens: 8000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          // short, fact-bound prose: low effort keeps the stream quick
          output_config: { effort: 'low' },
          system,
          messages: [{ role: 'user', content: prompt }],
        });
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
