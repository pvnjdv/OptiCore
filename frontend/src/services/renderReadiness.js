import { RENDER_WAKE_TIMEOUT_MS } from './requestTimeouts';

const IDLE_WINDOW_MS = 14 * 60_000;
const PROBE_TIMEOUT_MS = 8_000;
const PROBE_INTERVAL_MS = 3_000;

// Render may return its wake-up page while Django is still starting.
export function createRenderReadiness(baseURL) {
  const url = new URL(baseURL, window.location.origin);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.onrender.com')) {
    return { wait: () => undefined, markReady: () => {} };
  }

  let readyAt = 0;
  let pending;
  const markReady = () => { readyAt = Date.now(); };

  const probe = async () => {
    const deadline = Date.now() + RENDER_WAKE_TIMEOUT_MS;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(new URL('/', url), {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(Math.min(PROBE_TIMEOUT_MS, Math.max(1, deadline - Date.now()))),
        });
        if (response.ok && response.headers.get('Content-Type')?.includes('application/json')) {
          const data = await response.json();
          if (data.status === 'running') {
            markReady();
            return;
          }
        } else {
          response.body?.cancel().catch(() => {});
        }
      } catch {
        // A sleeping service may temporarily return a response the browser cannot read.
      }
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        await new Promise(resolve => setTimeout(resolve, Math.min(PROBE_INTERVAL_MS, remaining)));
      }
    }
    throw new Error('The server is still waking up. Please try again in a moment.');
  };

  return {
    markReady,
    wait() {
      if (Date.now() - readyAt < IDLE_WINDOW_MS) return undefined;
      pending ??= probe().finally(() => { pending = undefined; });
      return pending;
    },
  };
}
