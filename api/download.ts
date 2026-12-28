import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQueryParam, handleMediaProxyRequest } from '../lib/musicApi.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleMediaProxyRequest(req, res, {
    source: getQueryParam(req, 'source'),
    id: getQueryParam(req, 'id'),
    filename: getQueryParam(req, 'filename') || undefined,
    asAttachment: true,
  });
}
