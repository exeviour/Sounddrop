import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';

const AUDIUS_APP_NAME = 'sounddrop';
const USER_AGENT = 'SoundDropMusicApp/1.0';

export type TrackSource = 'audius' | 'itunes' | 'deezer' | 'dailymotion';
export type SearchMediaType = 'all' | 'audio' | 'video';

export interface NormalizedTrack {
  key: string;
  id: string;
  source: TrackSource;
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

export interface SearchApiResult {
  query: string;
  type: SearchMediaType;
  tracks: NormalizedTrack[];
  broadened: boolean;
  broadenedFrom?: string;
  sources: {
    deezer: number;
    audius: number;
    itunesAudio: number;
    itunesVideo: number;
    dailymotion: number;
  };
}

export interface ChartsApiResult {
  genre: string;
  type: SearchMediaType;
  tracks: NormalizedTrack[];
}

export function sanitizeFilename(raw: unknown, fallbackExt: string): string {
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

export function isValidAudiusId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,32}$/.test(id);
}

export function isValidNumericId(id: string): boolean {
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

async function fetchJsonWithTimeout(url: string, timeoutMs = 3000): Promise<any> {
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

const MEMORY_CACHE_TTL_MS = 5 * 60 * 1000;
const MEMORY_CACHE_MAX = 120;
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();

function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCached(key: string, value: unknown): void {
  if (responseCache.size >= MEMORY_CACHE_MAX) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { expiresAt: Date.now() + MEMORY_CACHE_TTL_MS, value });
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
  // ZA covers Southern African & Zimbabwean catalogs; US catches global releases without redundant ZW round-trip
  const regions = ['ZA', 'US'];
  const batches = await Promise.all(
    regions.map((country) =>
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=music&entity=song&limit=${limit}`,
        3000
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

async function queryItunesVideosMultiRegion(
  term: string,
  limit = 8,
  includeUs = false
): Promise<NormalizedTrack[]> {
  const regions = includeUs ? ['ZA', 'US'] : ['ZA'];
  const batches = await Promise.all(
    regions.map((country) =>
      fetchJsonWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=musicVideo&entity=musicVideo&limit=${limit}`,
        3000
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

function isValidDailymotionId(id: string): boolean {
  return /^[a-zA-Z0-9]{4,20}$/.test(id);
}

async function queryDailymotionVideos(term: string, limit = 8): Promise<NormalizedTrack[]> {
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  try {
    const json = await fetchJsonWithTimeout(
      `https://api.dailymotion.com/videos?search=${encodeURIComponent(term)}&fields=id,title,duration,thumbnail_480_url,owner.screenname,url&limit=${Math.max(limit, 10)}`,
      3000
    );
    if (!Array.isArray(json?.list)) return [];

    const mapped: NormalizedTrack[] = [];
    for (const raw of json.list) {
      const id = typeof raw?.id === 'string' ? raw.id : '';
      const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
      if (!id || !isValidDailymotionId(id) || !title) continue;

      const owner =
        typeof raw?.['owner.screenname'] === 'string' && raw['owner.screenname'].trim()
          ? raw['owner.screenname'].trim()
          : 'Dailymotion';
      const hay = `${title} ${owner}`.toLowerCase();

      if (words.length > 0 && !words.some((w) => hay.includes(w))) {
        continue;
      }

      const thumb =
        typeof raw?.thumbnail_480_url === 'string'
          ? raw.thumbnail_480_url.replace(/^http:\/\//, 'https://')
          : '';
      const durationSec = Number(raw?.duration) || 0;
      const pageUrl =
        typeof raw?.url === 'string' && raw.url.startsWith('http')
          ? raw.url
          : `https://www.dailymotion.com/video/${id}`;

      mapped.push({
        key: `dailymotion:${id}`,
        id,
        source: 'dailymotion',
        mediaKind: 'video',
        title,
        artist: owner,
        album: 'Music Video',
        genre: 'Video',
        releaseYear: '',
        durationSec,
        previewDurationSec: durationSec,
        isFullLength: true,
        artworkUrl: thumb,
        artworkFallbackUrl: thumb,
        formatLabel: 'Video',
        fileExt: 'mp4',
        streamUrl: `https://geo.dailymotion.com/player.html?video=${encodeURIComponent(id)}&autoplay=1`,
        downloadUrl: '',
        externalUrl: pageUrl,
        isDownloadableFlag: false,
      });

      if (mapped.length >= limit) break;
    }

    return mapped;
  } catch {
    return [];
  }
}

function mergeSearchResults(
  type: SearchMediaType,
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

async function executeSearchPass(q: string, type: SearchMediaType) {
  const [deezerTracks, audiusTracks, itunesAudioTracks, itunesVideoTracks, dailymotionTracks] =
    await Promise.all([
      type === 'video' ? Promise.resolve([]) : queryDeezerTracks(q, 14),
      type === 'video' ? Promise.resolve([]) : queryAudiusTracks(q, 6),
      type === 'video' ? Promise.resolve([]) : queryItunesAudioMultiRegion(q, 10),
      type === 'audio' ? Promise.resolve([]) : queryItunesVideosMultiRegion(q, 8, type === 'video'),
      type === 'audio'
        ? Promise.resolve([])
        : queryDailymotionVideos(q, type === 'video' ? 12 : 4),
    ]);

  const videoTracks = [...itunesVideoTracks, ...dailymotionTracks];
  return {
    deezerTracks,
    audiusTracks,
    itunesAudioTracks,
    itunesVideoTracks,
    dailymotionTracks,
    combined: mergeSearchResults(
      type,
      deezerTracks,
      audiusTracks,
      itunesAudioTracks,
      videoTracks
    ),
  };
}

export async function searchCatalog(rawQuery: string, rawType?: string): Promise<SearchApiResult> {
  const type: SearchMediaType = rawType === 'audio' || rawType === 'video' ? rawType : 'all';
  const q = rawQuery.trim().slice(0, 120);
  const cacheKey = `search:${type}:${q.toLowerCase()}`;
  const cached = getCached<SearchApiResult>(cacheKey);
  if (cached) return cached;

  const firstPass = await executeSearchPass(q, type);

  let tracks = firstPass.combined;
  let broadened = false;
  let sources = {
    deezer: firstPass.deezerTracks.length,
    audius: firstPass.audiusTracks.length,
    itunesAudio: firstPass.itunesAudioTracks.length,
    itunesVideo: firstPass.itunesVideoTracks.length,
    dailymotion: firstPass.dailymotionTracks.length,
  };

  // Lightweight Pass 2 fallback for multi-word queries
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (tracks.length < 4 && words.length >= 2) {
    if (type === 'video') {
      const dmFallback = await queryDailymotionVideos(words[0], 10);
      if (dmFallback.length > 0) {
        const seenKeys = new Set(tracks.map((t) => t.key));
        for (const t of dmFallback) {
          if (!seenKeys.has(t.key)) {
            seenKeys.add(t.key);
            tracks.push(t);
          }
        }
        sources.dailymotion += dmFallback.length;
        broadened = true;
      }
    } else {
      const candidates =
        words.length >= 3
          ? [words.slice(0, 2).join(' '), `${words[0]} zimbabwe`]
          : [words[0], `${words[0]} zimbabwe`];

      const uniqueCandidates = [...new Set(candidates)].filter(
        (c) => c.toLowerCase() !== q.toLowerCase()
      );

      const fallbackResults = await Promise.all(
        uniqueCandidates.map(async (term) => {
          const [dz, it] = await Promise.all([
            queryDeezerTracks(term, 10),
            fetchJsonWithTimeout(
              `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=ZA&media=music&entity=song&limit=10`,
              2500
            )
              .then((json) =>
                Array.isArray(json?.results)
                  ? json.results
                      .map(mapItunesAudio)
                      .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t))
                  : []
              )
              .catch(() => [] as NormalizedTrack[]),
          ]);
          return {
            deezerTracks: dz,
            itunesAudioTracks: it,
            combined: mergeSearchResults(type, dz, [], it, []),
          };
        })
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
          audius: sources.audius,
          itunesAudio: sources.itunesAudio + batch.itunesAudioTracks.length,
          itunesVideo: sources.itunesVideo,
          dailymotion: sources.dailymotion,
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
  }

  const result: SearchApiResult = {
    query: q,
    type,
    tracks,
    broadened,
    broadenedFrom: broadened ? q : undefined,
    sources,
  };
  if (tracks.length > 0) setCached(cacheKey, result);
  return result;
}

export async function fetchChartsCatalog(rawGenre?: string, rawType?: string): Promise<ChartsApiResult> {
  const genre = typeof rawGenre === 'string' && rawGenre.trim() ? rawGenre.trim() : 'All';
  const type: SearchMediaType = rawType === 'audio' || rawType === 'video' ? rawType : 'all';
  const cacheKey = `charts:${type}:${genre.toLowerCase()}`;
  const cached = getCached<ChartsApiResult>(cacheKey);
  if (cached) return cached;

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

  const preset = genreQueryMap[genre] || genreQueryMap.All;
  const audiusUrl = preset.audiusGenre
    ? `https://api.audius.co/v1/tracks/trending?genre=${encodeURIComponent(preset.audiusGenre)}&app_name=${AUDIUS_APP_NAME}&limit=8`
    : `https://api.audius.co/v1/tracks/trending?app_name=${AUDIUS_APP_NAME}&limit=8`;

  const [deezerTracks, audiusTracks, itunesAudioTracks, itunesVideoTracks, dailymotionTracks] =
    await Promise.all([
      type === 'video' ? Promise.resolve([]) : queryDeezerTracks(preset.deezerTerm, 12),
      type === 'video'
        ? Promise.resolve([])
        : fetchJsonWithTimeout(audiusUrl, 3000)
            .then((json) =>
              Array.isArray(json?.data)
                ? json.data
                    .map(mapAudiusTrack)
                    .filter((t: NormalizedTrack | null): t is NormalizedTrack => Boolean(t))
                : []
            )
            .catch(() => [] as NormalizedTrack[]),
      type === 'video' ? Promise.resolve([]) : queryItunesAudioMultiRegion(preset.itunesTerm, 10),
      type === 'audio' ? Promise.resolve([]) : queryItunesVideosMultiRegion(preset.itunesTerm, 6, type === 'video'),
      type === 'audio' ? Promise.resolve([]) : queryDailymotionVideos(preset.itunesTerm, type === 'video' ? 10 : 3),
    ]);

  const tracks = mergeSearchResults(
    type,
    deezerTracks,
    audiusTracks,
    itunesAudioTracks,
    [...itunesVideoTracks, ...dailymotionTracks]
  );

  const result: ChartsApiResult = {
    genre: genre in genreQueryMap ? genre : 'All',
    type,
    tracks,
  };
  if (tracks.length > 0) setCached(cacheKey, result);
  return result;
}

async function resolveItunesMedia(
  id: string
): Promise<{ url: string; contentType: string; ext: string; title: string; artist: string } | null> {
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

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function proxyUpstreamMedia(
  req: IncomingMessage,
  res: ServerResponse,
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
    sendJson(res, 502, { error: 'Invalid media redirect.' });
    return;
  }

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    const code = upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502;
    sendJson(res, code, { error: 'Media stream unavailable.' });
    return;
  }

  const contentType = upstreamRes.headers.get('content-type') || options.defaultContentType;
  res.statusCode = upstreamRes.status;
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
      sendJson(res, 502, { error: 'Stream interrupted.' });
    } else {
      res.end();
    }
  });
  nodeStream.pipe(res);
}

export async function handleMediaProxyRequest(
  req: IncomingMessage,
  res: ServerResponse,
  params: { source?: string; id?: string; filename?: string; asAttachment: boolean }
): Promise<void> {
  const source = params.source || '';
  const id = (params.id || '').trim();

  try {
    if (source === 'deezer' && isValidNumericId(id)) {
      const resolved = await resolveDeezerMedia(id);
      if (!resolved) {
        sendJson(res, 404, { error: params.asAttachment ? 'Track download not found.' : 'Track preview not found.' });
        return;
      }
      const fallbackName = `${resolved.artist} - ${resolved.title}`;
      const filename = sanitizeFilename(params.filename || fallbackName, 'mp3');
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: params.asAttachment,
        filename,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'audius' && isValidAudiusId(id)) {
      const filename = sanitizeFilename(params.filename || id, 'mp3');
      const targetUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;
      await proxyUpstreamMedia(req, res, targetUrl, {
        asAttachment: params.asAttachment,
        filename,
        defaultContentType: 'audio/mpeg',
      });
      return;
    }

    if (source === 'itunes' && isValidNumericId(id)) {
      const resolved = await resolveItunesMedia(id);
      if (!resolved) {
        sendJson(res, 404, { error: params.asAttachment ? 'Track download not found.' : 'Track preview not found.' });
        return;
      }
      const fallbackName = `${resolved.artist} - ${resolved.title}`;
      const filename = sanitizeFilename(params.filename || fallbackName, resolved.ext);
      await proxyUpstreamMedia(req, res, resolved.url, {
        asAttachment: params.asAttachment,
        filename,
        defaultContentType: resolved.contentType,
      });
      return;
    }

    sendJson(res, 400, { error: 'Invalid source or track ID.' });
  } catch {
    if (!res.headersSent) {
      sendJson(res, 502, {
        error: params.asAttachment
          ? 'Unable to download this track right now.'
          : 'Unable to stream this track right now.',
      });
    }
  }
}

export function getQueryParam(req: IncomingMessage, name: string): string {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  return parsed.searchParams.get(name) || '';
}
