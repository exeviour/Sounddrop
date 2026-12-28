import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  fetchChartsCatalog,
  handleHlsProxyRequest,
  handleMediaProxyRequest,
  searchCatalog,
} from './lib/musicApi.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');
app.use(express.json());

app.get('/api/search', async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const typeParam = typeof req.query.type === 'string' ? req.query.type : 'all';
  const pageParam = typeof req.query.page === 'string' ? req.query.page : '1';

  if (!rawQuery) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }

  try {
    const result = await searchCatalog(rawQuery, typeParam, pageParam);
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Search is temporarily unavailable.' });
  }
});

app.get('/api/charts', async (req: Request, res: Response) => {
  const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.trim() : 'All';
  const typeParam = typeof req.query.type === 'string' ? req.query.type : 'all';

  try {
    const result = await fetchChartsCatalog(rawGenre, typeParam);
    res.json(result);
  } catch {
    res.status(502).json({ error: 'Charts are temporarily unavailable.' });
  }
});

app.get('/api/stream', async (req: Request, res: Response) => {
  await handleMediaProxyRequest(req, res, {
    source: typeof req.query.source === 'string' ? req.query.source : '',
    id: typeof req.query.id === 'string' ? req.query.id : '',
    asAttachment: false,
  });
});

app.get('/api/download', async (req: Request, res: Response) => {
  await handleMediaProxyRequest(req, res, {
    source: typeof req.query.source === 'string' ? req.query.source : '',
    id: typeof req.query.id === 'string' ? req.query.id : '',
    filename: typeof req.query.filename === 'string' ? req.query.filename : undefined,
    asAttachment: true,
  });
});

app.get('/api/hls', async (req: Request, res: Response) => {
  await handleHlsProxyRequest(req, res, {
    id: typeof req.query.id === 'string' ? req.query.id : '',
    seg: typeof req.query.s === 'string' ? req.query.s : '',
    token: typeof req.query.t === 'string' ? req.query.t : '',
    url: typeof req.query.u === 'string' ? req.query.u : '',
  });
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SoundDrop server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
