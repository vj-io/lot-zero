// BFS-R8: requests that only make sense for a lot that exists (scope comparison, hold lists) wait for its trace.
// Pure; the key goes to useApi, which makes no request for a null key.

/** The key for a request that depends on the trace: the trace's own key once it succeeded, else null (no request). */
export function afterTrace(trace: { status: 'loading' | 'ok' | 'error' }, traceKey: string): string | null {
  return trace.status === 'ok' ? traceKey : null;
}
