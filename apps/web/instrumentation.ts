// Render's free plan stops the service after 15 minutes without inbound traffic, and GitHub ran the keep-alive
// workflow's 10-minute schedule only 3 times in 31 hours, so the 1 Dec 2026 smoke run waited 19.7 s for the landing page
// after a cold start. While the server runs on Render it requests its own public URL every 10 minutes, which counts as
// inbound traffic, until the end of 20 Dec 2026: the workspace's free services share 750 hours a month, and staying awake
// that long uses about 460 of them.
const KEEP_AWAKE_UNTIL = Date.parse('2026-12-21T00:00:00Z');

export function register() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !url) return;
  const timer = setInterval(() => {
    if (Date.now() >= KEEP_AWAKE_UNTIL) return clearInterval(timer);
    void fetch(`${url}/api/network`).catch(() => undefined);
  }, 10 * 60_000);
  timer.unref();
}
