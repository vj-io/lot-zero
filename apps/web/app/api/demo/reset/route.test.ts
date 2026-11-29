import { expect, it } from 'vitest';
import { POST } from './route';

it('POST /api/demo/reset answers 204 with no body (sessions are client-held)', async () => {
  const res = await POST();
  expect(res.status).toBe(204);
  expect(await res.text()).toBe('');
});
