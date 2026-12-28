import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQueryParam, searchCatalog } from '../lib/musicApi.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const q = getQueryParam(req, 'q').trim();
  const type = getQueryParam(req, 'type') || 'all';
  const page = getQueryParam(req, 'page') || '1';

  if (!q) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Search query is required.' }));
    return;
  }

  try {
    const result = await searchCatalog(q, type, page);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.end(JSON.stringify(result));
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Search is temporarily unavailable.' }));
  }
}
