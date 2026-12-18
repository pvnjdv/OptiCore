import api from './api';
import { CHAT_TIMEOUT_MS } from './requestTimeouts';

export async function chatStream(path, payload, onEvent, signal) {
  const stream = await api.post(path, { ...payload, stream: true }, {
    adapter: 'fetch', responseType: 'stream', timeout: CHAT_TIMEOUT_MS, signal,
  });
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const handleLine = line => {
    if (!line.trim()) return undefined;
    const event = JSON.parse(line);
    if (event.type === 'error') throw new Error(event.detail);
    if (event.type === 'done') return event.result;
    onEvent(event);
    return undefined;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      if (done && buffer.trim()) lines.push(buffer);
      for (const line of lines) {
        const result = handleLine(line);
        if (result !== undefined) return result;
      }
      if (done) throw new Error('The response was interrupted. Please try again.');
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
