import type { IncomingMessage, ServerResponse } from 'node:http';
import { fetchChartsCatalog, getQueryParam } from '../lib/musicApi.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const genre = getQueryParam(req, 'genre') || 'All';
  const type = getQueryParam(req, 'type') || 'all';

  try {
    const result = await fetchChartsCatalog(genre, type);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.end(JSON.stringify(result));
  } catch {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Charts are temporarily unavailable.' }));
  }
}
