import api from './api';
import { PAGINATION_TIMEOUT_MS } from './requestTimeouts';

export async function getAllPages(path) {
  const items = [];
  const [endpoint] = path.split('?');
  const seen = new Set();
  const deadline = AbortSignal.timeout(PAGINATION_TIMEOUT_MS);
  let next = path;

  while (next) {
    const query = new URL(next, 'https://pagination.invalid').search;
    if (seen.has(query)) throw new Error('The server returned a repeated results page.');
    seen.add(query);

    // Follow only the query string. The API's configured HTTPS host always stays in use.
    const response = await api.get(endpoint + query, { signal: deadline });
    if (Array.isArray(response)) return items.concat(response);
    if (!Array.isArray(response?.results)) throw new Error('The server returned an invalid results page.');
    items.push(...response.results);
    next = response.next;
  }
  return items;
}
