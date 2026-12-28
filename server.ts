import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const AUDIUS_APP_NAME = 'sounddrop';
const USER_AGENT = 'SoundDropMusicApp/1.0';

interface NormalizedTrack {
  key: string;
  id: string;
  source: 'audius' | 'itunes' | 'deezer';
  mediaKind: 'audio' | 'video';
  title: string;
  artist: string;
  album: string;
  genre: string;
  releaseYear: string;
  durationSec: number;
  previewDurationSec: number;
  isFullLength: boolean;
  artworkUrl: string;
  artworkFallbackUrl: string;
  formatLabel: string;
  fileExt: string;
  streamUrl: string;
  downloadUrl: string;
  externalUrl: string;
  playCount?: number;
  isDownloadableFlag?: boolean;
}

function sanitizeFilename(raw: unknown, fallbackExt: string): string {
  const input = typeof raw === 'string' ? raw : 'sounddrop-track';
  const cleaned = input
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
  if (!cleaned) return `sounddrop-track.${fallbackExt}`;
  if (cleaned.toLowerCase().endsWith(`.${fallbackExt}`)) return cleaned;
  return `${cleaned}.${fallbackExt}`;
}

function isValidAudiusId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,32}$/.test(id);
}

function isValidNumericId(id: string): boolean {
  return /^\d{3,20}$/.test(id);
}

function upscaleItunesArt(url?: string): string {
  if (!url) return '';
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.').replace(/^http:\/\//, 'https://');
}

function normalizeTextKey(title: string, artist: string): string {
  return `${title}::${artist}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mapDeezerTrack(raw: Record<string, any>): NormalizedTrack | null {
  const numericId = raw?.id;
  const id = numericId ? String(numericId) : '';
  if (!id || !isValidNumericId(id) || !raw?.preview) return null;

  const title = typeof raw?.title === 'string' ? raw.title.trim() : 'Untitled Track';
  const artist =
    typeof raw?.artist?.name === 'string' ? raw.artist.name.trim() : 'Unknown Artist';
  const album =
    typeof raw?.album?.title === 'string' ? raw.album.title.trim() : 'Single';
  const coverBig =
    typeof raw?.album?.cover_big === 'string'
      ? raw.album.cover_big
      : typeof raw?.album?.cover_medium === 'string'
        ? raw.album.cover_medium
        : '';
  const coverMedium =
    typeof raw?.album?.cover_medium === 'string' ? raw.album.cover_medium : '';
  const durationSec = Number(raw?.duration) || 30;
  const releaseDate = typeof raw?.release_date === 'string' ? raw.release_date : '';

  return {
    key: `deezer:${id}`,
    id,
    source: 'deezer',
    mediaKind: 'audio',
    title,
    artist,
    album,
    genre: 'Music',
    releaseYear: releaseDate ? releaseDate.slice(0, 4) : '',
    durationSec,
    previewDurationSec: 30,
    isFullLength: false,
    artworkUrl: coverBig.replace(/^http:\/\//, 'https://'),
    artworkFallbackUrl: coverMedium.replace(/^http:\/\//, 'https://'),
    formatLabel: 'MP3',
    fileExt: 'mp3',
    streamUrl: `/api/stream?source=deezer&id=${encodeURIComponent(id)}`,
    downloadUrl: `/api/download?source=deezer&id=${encodeURIComponent(id)}`,
    externalUrl: typeof raw?.link === 'string' ? raw.link : 'https://www.deezer.com',
  };
}

function mapAudiusTrack(raw: Record<string, any>): NormalizedTrack | null {
  const id = typeof raw?.id === 'string' ? raw.id : '';
  if (!id || !isValidAudiusId(id) || raw?.is_streamable === false) return null;

  const artworkObj = raw?.artwork || {};
  const artworkUrl =
    artworkObj['480x480'] || artworkObj['1000x1000'] || artworkObj['150x150'] || '';
  const artworkFallbackUrl = artworkObj['150x150'] || '';
  const duration = Number(raw?.duration) || 0;
  const title = typeof raw?.title === 'string' ? raw.title.trim() : 'Untitled Track';
  const artist =
    typeof raw?.user?.name === 'string'
      ? raw.user.name.trim()
      : typeof raw?.user?.handle === 'string'
        ? raw.user.handle.trim()
        : 'Unknown Artist';
  const releaseDate = typeof raw?.release_date === 'string' ? raw.release_date : '';
  const releaseYear = releaseDate ? releaseDate.slice(0, 4) : '';
  const permalink =
    typeof raw?.permalink === 'string' ? `https://audius.co${raw.permalink}` : 'https://audius.co';

  return {
    key: `audius:${id}`,
    id,
    source: 'audius',
    mediaKind: 'audio',
    title,
    artist,
    album: typeof raw?.mood === 'string' && raw.mood ? `${raw.mood} Release` : 'Single',
    genre: typeof raw?.genre === 'string' && raw.genre ? raw.genre : 'Music',
    releaseYear,
    durationSec: duration,
    previewDurationSec: duration,
    isFullLength: true,
    artworkUrl: artworkUrl.replace(/^http:\/\//, 'https://'),
    artworkFallbackUrl: artworkFallbackUrl.replace(/^http:\/\//, 'https://'),
    formatLabel: 'MP3',
    fileExt: 'mp3',
    streamUrl: `/api/stream?source=audius&id=${encodeURIComponent(id)}`,
    downloadUrl: `/api/download?source=audius&id=${encodeURIComponent(id)}`,
    externalUrl: permalink,
    playCount: typeof raw?.play_count === 'number' ? raw.play_count : undefined,
    isDownloadableFlag: Boolean(raw?.is_downloadable),
  };
}

function mapItunesAudio(raw: Record<string, any>): NormalizedTrack | null {
  const numericId = raw?.trackId;
  const id = numericId ? String(numericId) : '';
  if (!id || !isValidNumericId(id) || !raw?.previewUrl) return null;

  const durationSec = raw?.trackTimeMillis ? Math.round(Number(raw.trackTimeMillis) / 1000) : 30;
  const releaseDate = typeof raw?.releaseDate === 'string' ? raw.releaseDate : '';

  return {
    key: `itunes:${id}`,
    id,
    source: 'itunes',
    mediaKind: 'audio',
    title: typeof raw?.trackName === 'string' ? raw.trackName.trim() : 'Untitled Song',
    artist: typeof raw?.artistName === 'string' ? raw.artistName.trim() : 'Unknown Artist',
    album: typeof raw?.collectionName === 'string' ? raw.collectionName.trim() : 'Single',
    genre: typeof raw?.primaryGenreName === 'string' ? raw.primaryGenreName : 'Music',
    releaseYear: releaseDate ? releaseDate.slice(0, 4) : '',
    durationSec,
    previewDurationSec: 30,
    isFullLength: false,
    artworkUrl: upscaleItunesArt(raw?.artworkUrl100 || raw?.artworkUrl60),
    artworkFallbackUrl: typeof raw?.artworkUrl100 === 'string' ? raw.artworkUrl100 : '',
    formatLabel: 'M4A',
    fileExt: 'm4a',
    streamUrl: `/api/stream?source=itunes&id=${encodeURIComponent(id)}`,
    downloadUrl: `/api/download?source=itunes&id=${encodeURIComponent(id)}`,
    externalUrl:
      typeof raw?.trackViewUrl === 'string' ? raw.trackViewUrl : 'https://music.apple.com',
  };
}

function mapItunesVideo(raw: Record<string, any>): NormalizedTrack | null {
  const numericId = raw?.trackId;
  const id = numericId ? String(numericId) : '';
  if (!id || !isValidNumericId(id) || !raw?.previewUrl) return null;

  const durationSec = raw?.trackTimeMillis ? Math.round(Number(raw.trackTimeMillis) / 1000) : 30;
  const releaseDate = typeof raw?.releaseDate === 'string' ? raw.releaseDate : '';

  return {
    key: `itunes:${id}`,
    id,
    source: 'itunes',
    mediaKind: 'video',
    title: typeof raw?.trackName === 'string' ? raw.trackName.trim() : 'Untitled Video',
    artist: typeof raw?.artistName === 'string' ? raw.artistName.trim() : 'Unknown Artist',
    album: typeof raw?.collectionName === 'string' ? raw.collectionName.trim() : 'Music Video',
    genre: typeof raw?.primaryGenreName === 'string' ? raw.primaryGenreName : 'Music Video',
    releaseYear: releaseDate ? releaseDate.slice(0, 4) : '',
    durationSec,
    previewDurationSec: 30,
    isFullLength: false,
    artworkUrl: upscaleItunesArt(raw?.artworkUrl100 || raw?.artworkUrl60),
    artworkFallbackUrl: typeof raw?.artworkUrl100 === 'string' ? raw.artworkUrl100 : '',
    formatLabel: 'MP4',
    fileExt: 'mp4',
    streamUrl: `/api/stream?source=itunes&id=${encodeURIComponent(id)}`,
    downloadUrl: `/api/download?source=itunes&id=${encodeURIComponent(id)}`,
    externalUrl:
      typeof raw?.trackViewUrl === 'string' ? raw.trackViewUrl : 'https://music.apple.com',
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function queryDeezerTracks(term: string, limit = 16): Promise<NormalizedTrack[]> {
  try {
    const json = await fetchJsonWithTimeout(
      `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${limit}`
    );
    if (!Array.isArray(json?.data)) return [];
    return json.data
      .map(mapDeezerTrack)
      .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t));
  } catch {
    return [];
  }
}

async function queryAudiusTracks(term: string, limit = 10): Promise<NormalizedTrack[]> {
  try {
    const json = await fetchJsonWithTimeout(
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(term)}&app_name=${AUDIUS_APP_NAME}&limit=${limit}`
    );
    if (!Array.isArray(json?.data)) return [];
    return json.data
      .map(mapAudiusTrack)
      .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t));
  } catch {
    return [];
  }
}

async function queryItunesAudioMultiRegion(term: string, limit = 12): Promise<NormalizedTrack[]> {
  // Search Southern Africa (ZA, ZW) first so African & Zimbabwean catalogs surface accurately
  const regions = ['ZA', 'ZW', 'US'];
  const batches = await Promise.all(
    regions.map((country) =>
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=music&entity=song&limit=${limit}`
      )
        .then((json) =>
          Array.isArray(json?.results)
            ? json.results
                .map(mapItunesAudio)
                .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t))
            : []
        )
        .catch(() => [] as NormalizedTrack[])
    )
  );

  const seen = new Set<string>();
  const merged: NormalizedTrack[] = [];
  for (const batch of batches) {
    for (const track of batch) {
      if (!seen.has(track.key)) {
        seen.add(track.key);
        merged.push(track);
      }
    }
  }
  return merged;
}

async function queryItunesVideosMultiRegion(term: string, limit = 8): Promise<NormalizedTrack[]> {
  const regions = ['ZA', 'US'];
  const batches = await Promise.all(
    regions.map((country) =>
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=musicVideo&entity=musicVideo&limit=${limit}`
      )
        .then((json) =>
          Array.isArray(json?.results)
            ? json.results
                .map(mapItunesVideo)
                .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t))
            : []
        )
        .catch(() => [] as NormalizedTrack[])
    )
  );

  const seen = new Set<string>();
  const merged: NormalizedTrack[] = [];
  for (const batch of batches) {
    for (const track of batch) {
      if (!seen.has(track.key)) {
        seen.add(track.key);
        merged.push(track);
      }
    }
  }
  return merged;
}

function mergeSearchResults(
  type: 'all' | 'audio' | 'video',
  deezerTracks: NormalizedTrack[],
  audiusTracks: NormalizedTrack[],
  itunesAudioTracks: NormalizedTrack[],
  itunesVideoTracks: NormalizedTrack[]
): NormalizedTrack[] {
  const combined: NormalizedTrack[] = [];
  const seenKeys = new Set<string>();
  const seenTitleArtist = new Set<string>();

  const pushUnique = (track: NormalizedTrack) => {
    if (seenKeys.has(track.key)) return;
    const norm = `${track.mediaKind}:${normalizeTextKey(track.title, track.artist)}`;
    if (seenTitleArtist.has(norm)) return;
    seenKeys.add(track.key);
    seenTitleArtist.add(norm);
    combined.push(track);
  };

  // Prioritize Deezer (strongest African/Zim catalog + MP3) alongside iTunes ZA/ZW and Audius full-length MP3s
  const maxLen = Math.max(
    deezerTracks.length,
    itunesAudioTracks.length,
    audiusTracks.length,
    itunesVideoTracks.length
  );

  for (let i = 0; i < maxLen; i++) {
    if (i < deezerTracks.length) pushUnique(deezerTracks[i]);
    if (i < itunesAudioTracks.length) pushUnique(itunesAudioTracks[i]);
    if (i < audiusTracks.length) pushUnique(audiusTracks[i]);
    if (type !== 'audio' && i < itunesVideoTracks.length && (type === 'video' || i < 4)) {
      pushUnique(itunesVideoTracks[i]);
    }
  }

  return combined;
}

async function resolveItunesMedia(
  id: string
): Promise<{ url: string; contentType: string; ext: string; title: string; artist: string } | null> {
  // Check ZA first for regional tracks, then default US storefront
  for (const suffix of ['&country=ZA', '&country=ZW', '']) {
    try {
      const data = await fetchJsonWithTimeout(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}${suffix}`,
        7000
      );
      const item = Array.isArray(data?.results) ? data.results[0] : null;
      if (!item || typeof item.previewUrl !== 'string') continue;

      const parsed = new URL(item.previewUrl);
      const allowedHosts = ['audio-ssl.itunes.apple.com', 'video-ssl.itunes.apple.com'];
      if (!allowedHosts.includes(parsed.hostname)) continue;

      const isVideo =
        item.kind === 'music-video' ||
        parsed.pathname.endsWith('.m4v') ||
        parsed.pathname.endsWith('.mp4');
      return {
        url: parsed.toString(),
        contentType: isVideo ? 'video/mp4' : 'audio/mp4',
        ext: isVideo ? 'mp4' : 'm4a',
        title: typeof item.trackName === 'string' ? item.trackName : 'track',
        artist: typeof item.artistName === 'string' ? item.artistName : 'artist',
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function resolveDeezerMedia(
  id: string
): Promise<{ url: string; contentType: string; ext: string; title: string; artist: string } | null> {
  const data = await fetchJsonWithTimeout(
    `https://api.deezer.com/track/${encodeURIComponent(id)}`,
    7000
  );
  if (!data || typeof data.preview !== 'string' || !data.preview) return null;

  const parsed = new URL(data.preview);
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.dzcdn.net')) {
    return null;
  }

  return {
    url: parsed.toString(),
    contentType: 'audio/mpeg',
    ext: 'mp3',
    title: typeof data.title === 'string' ? data.title : 'track',
    artist: typeof data.artist?.name === 'string' ? data.artist.name : 'artist',
  };
}

function isAllowedRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.length > 3;
  } catch {
    return false;
  }
}

async function proxyUpstreamMedia(
  req: Request,
  res: Response,
  targetUrl: string,
  options: { asAttachment: boolean; filename: string; defaultContentType: string }
): Promise<void> {
  const upstreamHeaders: Record<string, string> = {
    'User-Agent': USER_AGENT,
  };
  if (!options.asAttachment && typeof req.headers.range === 'string') {
    upstreamHeaders.Range = req.headers.range;
  }

  const controller = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const upstreamRes = await fetch(targetUrl, {
    headers: upstreamHeaders,
    redirect: 'follow',
    signal: controller.signal,
  });

  if (upstreamRes.url && !isAllowedRedirectUrl(upstreamRes.url)) {
    res.status(502).json({ error: 'Invalid media redirect.' });
    return;
  }

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    res
      .status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502)
      .json({
        error: 'Media stream unavailable.',
      });
    return;
  }

  const contentType = upstreamRes.headers.get('content-type') || options.defaultContentType;
  res.status(upstreamRes.status);
  res.setHeader('Content-Type', options.asAttachment ? options.defaultContentType : contentType);
  res.setHeader('Accept-Ranges', upstreamRes.headers.get('accept-ranges') || 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const contentLength = upstreamRes.headers.get('content-length');
  if (contentLength) {
    res.setHeader('Content-Length', contentLength);
  }
  const contentRange = upstreamRes.headers.get('content-range');
  if (contentRange) {
    res.setHeader('Content-Range', contentRange);
  }

  if (options.asAttachment) {
    const safeAscii = options.filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(options.filename)}`
    );
  }

  if (!upstreamRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(upstreamRes.body as any);
  nodeStream.on('error', () => {
    if (!res.headersSent) {
      res.status(502).end();
    } else {
      res.end();
    }
  });
  nodeStream.pipe(res);
}

const app = express();
app.disable('x-powered-by');
app.use(express.json());

async function executeSearchPass(q: string, type: 'all' | 'audio' | 'video') {
  const [deezerTracks, audiusTracks, itunesAudioTracks, itunesVideoTracks] = await Promise.all([
    type === 'video' ? Promise.resolve([]) : queryDeezerTracks(q, 16),
    type === 'video' ? Promise.resolve([]) : queryAudiusTracks(q, 8),
    type === 'video' ? Promise.resolve([]) : queryItunesAudioMultiRegion(q, 10),
    type === 'audio' ? Promise.resolve([]) : queryItunesVideosMultiRegion(q, 8),
  ]);

  return {
    deezerTracks,
    audiusTracks,
    itunesAudioTracks,
    itunesVideoTracks,
    combined: mergeSearchResults(
      type,
      deezerTracks,
      audiusTracks,
      itunesAudioTracks,
      itunesVideoTracks
    ),
  };
}

// GET /api/search?q=...&type=all|audio|video
app.get('/api/search', async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const typeParam = typeof req.query.type === 'string' ? req.query.type : 'all';
  const type = typeParam === 'audio' || typeParam === 'video' ? typeParam : 'all';

  if (!rawQuery) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }

  const q = rawQuery.slice(0, 120);
  const firstPass = await executeSearchPass(q, type);

  let tracks = firstPass.combined;
  let broadened = false;
  let sources = {
    deezer: firstPass.deezerTracks.length,
    audius: firstPass.audiusTracks.length,
    itunesAudio: firstPass.itunesAudioTracks.length,
    itunesVideo: firstPass.itunesVideoTracks.length,
  };

  // Multi-pass fallback for regional/Shona/African queries that don't match every word verbatim
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (tracks.length < 4 && words.length >= 2) {
    const candidates: string[] = [];
    if (words.length >= 3) {
      candidates.push(words.slice(0, 2).join(' '));
      candidates.push(words.slice(1).join(' '));
      candidates.push(`${words[0]} zimbabwe`);
    } else {
      candidates.push(words[0]);
      candidates.push(words[1]);
      candidates.push(`${words[0]} zimbabwe`);
    }

    const uniqueCandidates = [...new Set(candidates)].filter(
      (c) => c.toLowerCase() !== q.toLowerCase()
    );

    const fallbackResults = await Promise.all(
      uniqueCandidates.map((term) => executeSearchPass(term, type))
    );

    const seenKeys = new Set(tracks.map((t) => t.key));
    const seenTitles = new Set(
      tracks.map((t) => `${t.mediaKind}:${normalizeTextKey(t.title, t.artist)}`)
    );

    const extra: NormalizedTrack[] = [];
    for (const batch of fallbackResults) {
      for (const track of batch.combined) {
        const norm = `${track.mediaKind}:${normalizeTextKey(track.title, track.artist)}`;
        if (seenKeys.has(track.key) || seenTitles.has(norm)) continue;
        seenKeys.add(track.key);
        seenTitles.add(norm);
        extra.push(track);
      }
      sources = {
        deezer: sources.deezer + batch.deezerTracks.length,
        audius: sources.audius + batch.audiusTracks.length,
        itunesAudio: sources.itunesAudio + batch.itunesAudioTracks.length,
        itunesVideo: sources.itunesVideo + batch.itunesVideoTracks.length,
      };
    }

    if (extra.length > 0) {
      const lowerWords = words.map((w) => w.toLowerCase());
      const scoreTrack = (t: NormalizedTrack) => {
        const hayTitle = t.title.toLowerCase();
        const hayArtist = t.artist.toLowerCase();
        const hayAlbum = t.album.toLowerCase();
        let score = 0;
        for (const w of lowerWords) {
          if (hayArtist.includes(w)) score += 4;
          if (hayTitle.includes(w)) score += 3;
          if (hayAlbum.includes(w)) score += 1;
        }
        return score;
      };
      extra.sort((a, b) => scoreTrack(b) - scoreTrack(a));
      tracks = [...tracks, ...extra.filter((t) => scoreTrack(t) > 0 || tracks.length === 0)].slice(0, 32);
      if (tracks.length === 0) {
        tracks = extra.slice(0, 12);
      }
      broadened = true;
    }
  }

  res.json({
    query: q,
    type,
    tracks,
    broadened,
    broadenedFrom: broadened ? q : undefined,
    sources,
  });
});

// GET /api/charts?genre=...&type=all|audio|video
app.get('/api/charts', async (req: Request, res: Response) => {
  const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.trim() : 'All';
  const typeParam = typeof req.query.type === 'string' ? req.query.type : 'all';
  const type = typeParam === 'audio' || typeParam === 'video' ? typeParam : 'all';

  const genreQueryMap: Record<
    string,
    { audiusGenre: string; deezerTerm: string; itunesTerm: string }
  > = {
    All: {
      audiusGenre: '',
      deezerTerm: 'afrobeats amapiano hits',
      itunesTerm: 'top hits 2026',
    },
    Zimdancehall: {
      audiusGenre: 'Reggae',
      deezerTerm: 'zimdancehall',
      itunesTerm: 'zimdancehall winky d',
    },
    Amapiano: {
      audiusGenre: 'Electronic',
      deezerTerm: 'amapiano hits',
      itunesTerm: 'amapiano kabza de small',
    },
    Afrobeats: {
      audiusGenre: 'World',
      deezerTerm: 'afrobeats hits',
      itunesTerm: 'afrobeats hits',
    },
    'Hip-Hop': {
      audiusGenre: 'Hip-Hop/Rap',
      deezerTerm: 'hip hop hits',
      itunesTerm: 'hip hop hits',
    },
    Pop: {
      audiusGenre: 'Pop',
      deezerTerm: 'pop hits',
      itunesTerm: 'pop hits',
    },
    'R&B': {
      audiusGenre: 'R&B/Soul',
      deezerTerm: 'rnb soul hits',
      itunesTerm: 'rnb soul hits',
    },
    Electronic: {
      audiusGenre: 'Electronic',
      deezerTerm: 'electronic dance hits',
      itunesTerm: 'electronic dance hits',
    },
    Reggae: {
      audiusGenre: 'Reggae',
      deezerTerm: 'reggae dancehall hits',
      itunesTerm: 'reggae dancehall hits',
    },
  };

  const preset = genreQueryMap[rawGenre] || genreQueryMap.All;
  const audiusUrl = preset.audiusGenre
    ? `https://api.audius.co/v1/tracks/trending?genre=${encodeURIComponent(preset.audiusGenre)}&app_name=${AUDIUS_APP_NAME}&limit=8`
    : `https://api.audius.co/v1/tracks/trending?app_name=${AUDIUS_APP_NAME}&limit=8`;

  const [deezerTracks, audiusTracks, itunesAudioTracks, itunesVideoTracks] = await Promise.all([
    type === 'video' ? Promise.resolve([]) : queryDeezerTracks(preset.deezerTerm, 14),
    type === 'video'
      ? Promise.resolve([])
      : fetchJsonWithTimeout(audiusUrl)
          .then((json) =>
            Array.isArray(json?.data)
              ? json.data
                  .map(mapAudiusTrack)
                  .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t))
              : []
          )
          .catch(() => [] as NormalizedTrack[]),
    type === 'video' ? Promise.resolve([]) : queryItunesAudioMultiRegion(preset.itunesTerm, 10),
    type === 'audio' ? Promise.resolve([]) : queryItunesVideosMultiRegion(preset.itunesTerm, 8),
  ]);

  const tracks = mergeSearchResults(
    type,
    deezerTracks,
    audiusTracks,
    itunesAudioTracks,
    itunesVideoTracks
  );

  res.json({
    genre: rawGenre in genreQueryMap ? rawGenre : 'All',
    type,
    tracks,
  });
});

// GET /api/stream?source=deezer|audius|itunes&id=...
app.get('/api/stream', async (req: Request, res: Response) => {
  const source = req.query.source;
  const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';

  try {
    if (source === 'deezer' && isValidNumericId(id)) {
      const resolved = await resolveDeezerMedia(id);
      if (!resolved) {
        res.status(404).json({ error: 'Track preview not found.' });
        return;
      }
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: false,
        filename: `${id}.mp3`,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'audius' && isValidAudiusId(id)) {
      const targetUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;
      await proxyUpstreamMedia(req, res, targetUrl, {
        asAttachment: false,
        filename: `${id}.mp3`,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'itunes' && isValidNumericId(id)) {
      const resolved = await resolveItunesMedia(id);
      if (!resolved) {
        res.status(404).json({ error: 'Track preview not found.' });
        return;
      }
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: false,
        filename: `${id}.${resolved.ext}`,
        defaultContentType: resolved.contentType,
      });
      return;
    }

    res.status(400).json({ error: 'Invalid source or track ID.' });
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Unable to stream this track right now.' });
    }
  }
});

// GET /api/download?source=deezer|audius|itunes&id=...&filename=...
app.get('/api/download', async (req: Request, res: Response) => {
  const source = req.query.source;
  const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';

  try {
    if (source === 'deezer' && isValidNumericId(id)) {
      const resolved = await resolveDeezerMedia(id);
      if (!resolved) {
        res.status(404).json({ error: 'Track download not found.' });
        return;
      }
      const fallbackName = `${resolved.artist} - ${resolved.title}`;
      const filename = sanitizeFilename(req.query.filename || fallbackName, 'mp3');
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: true,
        filename,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'audius' && isValidAudiusId(id)) {
      const filename = sanitizeFilename(req.query.filename, 'mp3');
      const targetUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;
      await proxyUpstreamMedia(req, res, targetUrl, {
        asAttachment: true,
        filename,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'itunes' && isValidNumericId(id)) {
      const resolved = await resolveItunesMedia(id);
      if (!resolved) {
        res.status(404).json({ error: 'Track download not found.' });
        return;
      }
      const fallbackName = `${resolved.artist} - ${resolved.title}`;
      const filename = sanitizeFilename(req.query.filename || fallbackName, resolved.ext);
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: true,
        filename,
        defaultContentType: resolved.contentType,
      });
      return;
    }

    res.status(400).json({ error: 'Invalid source or track ID.' });
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: 'Unable to download this track right now.' });
    }
  }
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
