import api from './api';

export async function getAllPages(path) {
  const items = [];
  let next = path;
  while (next) {
    const response = await api.get(next);
    if (Array.isArray(response)) return items.concat(response);
    items.push(...(response.results || []));
    next = response.next;
  }
  return items;
}
