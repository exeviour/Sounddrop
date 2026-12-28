import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQueryParam, searchCatalog } from '../lib/musicApi.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const q = getQueryParam(req, 'q').trim();
  const type = getQueryParam(req, 'type') || 'all';

  if (!q) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Search query is required.' }));
    return;
  }

  try {
    const result = await searchCatalog(q, type);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
    res.end(JSON.stringify(result));
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Search is temporarily unavailable.' }));
  }
}
