import 'server-only';
import { z } from 'zod';

// Model access for the Ghost Crew narratives (GC-2). With ANTHROPIC_API_KEY set, text comes from Claude; without it
// the agents fill deterministic templates and the run is labelled TEMPLATE_LABEL on screen (CONTRACT decision 6).
// ponytail: raw HTTP to the Messages API because apps/web does not depend on @anthropic-ai/sdk (no installs in
// this build); swap to the SDK client once the dependency is added.

export const TEMPLATE_LABEL = 'template (no model key configured)';
export const CREW_MODEL = 'claude-opus-5-5';
const API_URL = 'https://api.anthropic.com/v1/messages';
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

const MessageResponse = z.object({
  model: z.string(),
  stop_reason: z.string().nullable(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});
const ErrorBody = z.object({ error: z.object({ message: z.string() }) });

export function anthropicModel(apiKey: string, fetchImpl: typeof fetch = fetch): CrewModel {
  return {
    id: CREW_MODEL,
    async complete(system, prompt) {
      const res = await fetchImpl(API_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2026-10-21',
          'anthropic-beta': 'server-side-fallback-2026-07-01',
        },
        body: JSON.stringify({
          model: CREW_MODEL,
          max_tokens: 8000,
          // short, fact-bound prose: low effort keeps the stream quick
          output_config: { effort: 'low' },
          fallbacks: 'default',
          system,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      const body: unknown = await res.json().catch(() => undefined);
      if (!res.ok) {
        const e = ErrorBody.safeParse(body);
        throw new Error(`Model API answered HTTP ${res.status}${e.success ? `: ${e.data.error.message}` : ''}`);
      }
      const msg = MessageResponse.safeParse(body);
      if (!msg.success) throw new Error('Model API response did not match the expected shape');
      if (msg.data.stop_reason === 'refusal') throw new Error('The model declined to write this text');
      if (msg.data.stop_reason === 'max_tokens') throw new Error('The model ran out of output tokens');
      const text = msg.data.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text ?? '')
        .join('')
        .trim();
      if (!text) throw new Error('The model returned no text');
      return { text, model: msg.data.model };
    },
  };
}

/** The configured model, or undefined (template mode) when no key is set. */
export function modelFromEnv(env: Record<string, string | undefined> = process.env): CrewModel | undefined {
  const key = env.ANTHROPIC_API_KEY?.trim();
  return key ? anthropicModel(key) : undefined;
}
