import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQueryParam, handleHlsProxyRequest } from '../lib/musicApi.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleHlsProxyRequest(req, res, {
    id: getQueryParam(req, 'id'),
    seg: getQueryParam(req, 's'),
    token: getQueryParam(req, 't'),
    url: getQueryParam(req, 'u'),
  });
}
