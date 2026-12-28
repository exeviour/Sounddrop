import type { ChartsResponse, MusicTrack, SearchMediaFilter, SearchResponse } from '../types.ts';

const AUDIUS_APP_NAME = 'sounddrop';

function upscaleItunesArt(url?: string): string {
  if (!url) return '';
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.').replace(/^http:\/\//, 'https://');
}

function normalizeTextKey(title: string, artist: string): string {
  return `${title}::${artist}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mapDeezerClient(raw: Record<string, any>): MusicTrack | null {
  const id = raw?.id ? String(raw.id) : '';
  const preview = typeof raw?.preview === 'string' ? raw.preview.replace(/^http:\/\//, 'https://') : '';
  if (!id || !preview) return null;

  return {
    key: `deezer:${id}`,
    id,
    source: 'deezer',
    mediaKind: 'audio',
    title: typeof raw?.title === 'string' ? raw.title.trim() : 'Untitled Track',
    artist: typeof raw?.artist?.name === 'string' ? raw.artist.name.trim() : 'Unknown Artist',
    album: typeof raw?.album?.title === 'string' ? raw.album.title.trim() : 'Single',
    genre: 'Music',
    releaseYear: typeof raw?.release_date === 'string' ? raw.release_date.slice(0, 4) : '',
    durationSec: Number(raw?.duration) || 30,
    previewDurationSec: 30,
    isFullLength: false,
    artworkUrl: (raw?.album?.cover_big || raw?.album?.cover_medium || '').replace(/^http:\/\//, 'https://'),
    artworkFallbackUrl: (raw?.album?.cover_medium || '').replace(/^http:\/\//, 'https://'),
    formatLabel: 'MP3',
    fileExt: 'mp3',
    streamUrl: preview,
    downloadUrl: preview,
    externalUrl: typeof raw?.link === 'string' ? raw.link : 'https://www.deezer.com',
  };
}

function mapAudiusClient(raw: Record<string, any>): MusicTrack | null {
  const id = typeof raw?.id === 'string' ? raw.id : '';
  if (!id || raw?.is_streamable === false) return null;

  const artworkObj = raw?.artwork || {};
  const artworkUrl = (artworkObj['480x480'] || artworkObj['1000x1000'] || artworkObj['150x150'] || '').replace(/^http:\/\//, 'https://');
  const stream = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=${AUDIUS_APP_NAME}`;

  return {
    key: `audius:${id}`,
    id,
    source: 'audius',
    mediaKind: 'audio',
    title: typeof raw?.title === 'string' ? raw.title.trim() : 'Untitled Track',
    artist: typeof raw?.user?.name === 'string' ? raw.user.name.trim() : raw?.user?.handle || 'Unknown Artist',
    album: typeof raw?.mood === 'string' && raw.mood ? `${raw.mood} Release` : 'Single',
    genre: typeof raw?.genre === 'string' && raw.genre ? raw.genre : 'Music',
    releaseYear: typeof raw?.release_date === 'string' ? raw.release_date.slice(0, 4) : '',
    durationSec: Number(raw?.duration) || 0,
    previewDurationSec: Number(raw?.duration) || 0,
    isFullLength: true,
    artworkUrl,
    artworkFallbackUrl: (artworkObj['150x150'] || '').replace(/^http:\/\//, 'https://'),
    formatLabel: 'MP3',
    fileExt: 'mp3',
    streamUrl: stream,
    downloadUrl: stream,
    externalUrl: typeof raw?.permalink === 'string' ? `https://audius.co${raw.permalink}` : 'https://audius.co',
    playCount: typeof raw?.play_count === 'number' ? raw.play_count : undefined,
    isDownloadableFlag: Boolean(raw?.is_downloadable),
  };
}

function mapItunesClient(raw: Record<string, any>, isVideo: boolean): MusicTrack | null {
  const id = raw?.trackId ? String(raw.trackId) : '';
  const preview = typeof raw?.previewUrl === 'string' ? raw.previewUrl.replace(/^http:\/\//, 'https://') : '';
  if (!id || !preview) return null;

  return {
    key: `itunes:${id}`,
    id,
    source: 'itunes',
    mediaKind: isVideo ? 'video' : 'audio',
    title: typeof raw?.trackName === 'string' ? raw.trackName.trim() : isVideo ? 'Untitled Video' : 'Untitled Song',
    artist: typeof raw?.artistName === 'string' ? raw.artistName.trim() : 'Unknown Artist',
    album: typeof raw?.collectionName === 'string' ? raw.collectionName.trim() : isVideo ? 'Music Video' : 'Single',
    genre: typeof raw?.primaryGenreName === 'string' ? raw.primaryGenreName : isVideo ? 'Music Video' : 'Music',
    releaseYear: typeof raw?.releaseDate === 'string' ? raw.releaseDate.slice(0, 4) : '',
    durationSec: raw?.trackTimeMillis ? Math.round(Number(raw.trackTimeMillis) / 1000) : 30,
    previewDurationSec: 30,
    isFullLength: false,
    artworkUrl: upscaleItunesArt(raw?.artworkUrl100 || raw?.artworkUrl60),
    artworkFallbackUrl: typeof raw?.artworkUrl100 === 'string' ? raw.artworkUrl100.replace(/^http:\/\//, 'https://') : '',
    formatLabel: isVideo ? 'MP4' : 'M4A',
    fileExt: isVideo ? 'mp4' : 'm4a',
    streamUrl: preview,
    downloadUrl: preview,
    externalUrl: typeof raw?.trackViewUrl === 'string' ? raw.trackViewUrl : 'https://music.apple.com',
  };
}

function fetchDeezerJsonp(term: string, limit = 14): Promise<MusicTrack[]> {
  return new Promise((resolve) => {
    const cbName = `__sd_dz_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        // ignore
      }
      script.remove();
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve([]);
    }, 3000);

    (window as unknown as Record<string, (data: any) => void>)[cbName] = (data: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      const tracks = Array.isArray(data?.data)
        ? data.data.map(mapDeezerClient).filter((t: MusicTrack | null): t is MusicTrack => Boolean(t))
        : [];
      resolve(tracks);
    };

    script.src = `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${limit}&output=jsonp&callback=${cbName}`;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve([]);
    };
    document.head.appendChild(script);
  });
}

async function fetchJsonAbortable(url: string, timeoutMs = 3000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAudiusClient(term: string, limit = 6): Promise<MusicTrack[]> {
  const json = await fetchJsonAbortable(
    `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(term)}&app_name=${AUDIUS_APP_NAME}&limit=${limit}`,
    3000
  );
  return Array.isArray(json?.data)
    ? json.data.map(mapAudiusClient).filter((t: MusicTrack | null): t is MusicTrack => Boolean(t))
    : [];
}

async function fetchItunesClient(term: string, isVideo: boolean, limit = 10): Promise<MusicTrack[]> {
  const regions = isVideo ? ['ZA', 'US'] : ['ZA', 'US'];
  const entity = isVideo ? 'musicVideo' : 'song';
  const media = isVideo ? 'musicVideo' : 'music';

  const batches = await Promise.all(
    regions.map(async (country) => {
      const json = await fetchJsonAbortable(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${country}&media=${media}&entity=${entity}&limit=${limit}`,
        3000
      );
      return Array.isArray(json?.results)
        ? json.results
            .map((r: Record<string, any>) => mapItunesClient(r, isVideo))
            .filter((t: MusicTrack | null): t is MusicTrack => Boolean(t))
        : [];
    })
  );

  const seen = new Set<string>();
  const merged: MusicTrack[] = [];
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

async function fetchDailymotionClient(term: string, limit = 10): Promise<MusicTrack[]> {
  const words = term
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const json = await fetchJsonAbortable(
    `https://api.dailymotion.com/videos?search=${encodeURIComponent(term)}&fields=id,title,duration,thumbnail_480_url,owner.screenname,url&limit=${Math.max(limit, 10)}`,
    3000
  );
  if (!Array.isArray(json?.list)) return [];

  const tracks: MusicTrack[] = [];
  for (const raw of json.list) {
    const id = typeof raw?.id === 'string' ? raw.id : '';
    const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
    if (!id || !/^[a-zA-Z0-9]{4,20}$/.test(id) || !title) continue;

    const owner =
      typeof raw?.['owner.screenname'] === 'string' && raw['owner.screenname'].trim()
        ? raw['owner.screenname'].trim()
        : 'Dailymotion';
    const hay = `${title} ${owner}`.toLowerCase();
    if (words.length > 0 && !words.some((w) => hay.includes(w))) continue;

    const thumb = typeof raw?.thumbnail_480_url === 'string'
      ? raw.thumbnail_480_url.replace(/^http:\/\//, 'https://')
      : '';
    const durationSec = Number(raw?.duration) || 0;
    tracks.push({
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
      externalUrl: typeof raw?.url === 'string' && raw.url.startsWith('http')
        ? raw.url
        : `https://www.dailymotion.com/video/${id}`,
      isDownloadableFlag: false,
    });
    if (tracks.length >= limit) break;
  }
  return tracks;
}

function mergeTracks(
  type: SearchMediaFilter,
  deezer: MusicTrack[],
  audius: MusicTrack[],
  itunesAudio: MusicTrack[],
  videoTracks: MusicTrack[]
): MusicTrack[] {
  const combined: MusicTrack[] = [];
  const seenKeys = new Set<string>();
  const seenTitles = new Set<string>();

  const push = (t: MusicTrack) => {
    const norm = `${t.mediaKind}:${normalizeTextKey(t.title, t.artist)}`;
    if (seenKeys.has(t.key) || seenTitles.has(norm)) return;
    seenKeys.add(t.key);
    seenTitles.add(norm);
    combined.push(t);
  };

  const maxLen = Math.max(deezer.length, itunesAudio.length, audius.length, videoTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < deezer.length) push(deezer[i]);
    if (i < itunesAudio.length) push(itunesAudio[i]);
    if (i < audius.length) push(audius[i]);
    if (type !== 'audio' && i < videoTracks.length && (type === 'video' || i < 4)) {
      push(videoTracks[i]);
    }
  }
  return combined;
}

async function runClientPass(q: string, type: SearchMediaFilter) {
  const [deezer, audius, itunesAudio, itunesVideo, dailymotion] = await Promise.all([
    type === 'video' ? Promise.resolve([]) : fetchDeezerJsonp(q, 14),
    type === 'video' ? Promise.resolve([]) : fetchAudiusClient(q, 6),
    type === 'video' ? Promise.resolve([]) : fetchItunesClient(q, false, 10),
    type === 'audio' ? Promise.resolve([]) : fetchItunesClient(q, true, 8),
    type === 'audio' ? Promise.resolve([]) : fetchDailymotionClient(q, type === 'video' ? 12 : 4),
  ]);

  return {
    deezer,
    audius,
    itunesAudio,
    itunesVideo,
    dailymotion,
    combined: mergeTracks(type, deezer, audius, itunesAudio, [...itunesVideo, ...dailymotion]),
  };
}

export async function searchMusicDirect(query: string, type: SearchMediaFilter): Promise<SearchResponse> {
  const q = query.trim().slice(0, 120);
  const first = await runClientPass(q, type);

  let tracks = first.combined;
  let broadened = false;
  let sources = {
    deezer: first.deezer.length,
    audius: first.audius.length,
    itunesAudio: first.itunesAudio.length,
    itunesVideo: first.itunesVideo.length,
    dailymotion: first.dailymotion.length,
  };

  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (tracks.length < 4 && words.length >= 2) {
    if (type === 'video') {
      const dm = await fetchDailymotionClient(words[0], 10);
      const seenKeys = new Set(tracks.map((t) => t.key));
      for (const t of dm) {
        if (!seenKeys.has(t.key)) {
          seenKeys.add(t.key);
          tracks.push(t);
        }
      }
      sources.dailymotion += dm.length;
      if (dm.length > 0) broadened = true;
    } else {
      const candidates =
        words.length >= 3
          ? [words.slice(0, 2).join(' '), `${words[0]} zimbabwe`]
          : [words[0], `${words[0]} zimbabwe`];
      const unique = [...new Set(candidates)].filter((c) => c.toLowerCase() !== q.toLowerCase());
      const fallbacks = await Promise.all(unique.map((term) => runClientPass(term, type)));

      const seenKeys = new Set(tracks.map((t) => t.key));
      const seenTitles = new Set(tracks.map((t) => `${t.mediaKind}:${normalizeTextKey(t.title, t.artist)}`));
      const extra: MusicTrack[] = [];

      for (const batch of fallbacks) {
        for (const track of batch.combined) {
          const norm = `${track.mediaKind}:${normalizeTextKey(track.title, track.artist)}`;
          if (seenKeys.has(track.key) || seenTitles.has(norm)) continue;
          seenKeys.add(track.key);
          seenTitles.add(norm);
          extra.push(track);
        }
        sources = {
          deezer: sources.deezer + batch.deezer.length,
          audius: sources.audius + batch.audius.length,
          itunesAudio: sources.itunesAudio + batch.itunesAudio.length,
          itunesVideo: sources.itunesVideo + batch.itunesVideo.length,
          dailymotion: sources.dailymotion + batch.dailymotion.length,
        };
      }

      if (extra.length > 0) {
        const lowerWords = words.map((w) => w.toLowerCase());
        const score = (t: MusicTrack) => {
          const ht = t.title.toLowerCase();
          const ha = t.artist.toLowerCase();
          const hal = t.album.toLowerCase();
          let s = 0;
          for (const w of lowerWords) {
            if (ha.includes(w)) s += 4;
            if (ht.includes(w)) s += 3;
            if (hal.includes(w)) s += 1;
          }
          return s;
        };
        extra.sort((a, b) => score(b) - score(a));
        tracks = [...tracks, ...extra.filter((t) => score(t) > 0 || tracks.length === 0)].slice(0, 32);
        if (tracks.length === 0) tracks = extra.slice(0, 12);
        broadened = true;
      }
    }
  }

  return {
    query: q,
    type,
    tracks,
    broadened,
    broadenedFrom: broadened ? q : undefined,
    sources,
  };
}

export async function fetchChartsDirect(genre: string, type: SearchMediaFilter): Promise<ChartsResponse> {
  const map: Record<string, { audiusGenre: string; deezerTerm: string; itunesTerm: string }> = {
    All: { audiusGenre: '', deezerTerm: 'afrobeats amapiano hits', itunesTerm: 'top hits 2026' },
    Zimdancehall: { audiusGenre: 'Reggae', deezerTerm: 'zimdancehall', itunesTerm: 'zimdancehall winky d' },
    Amapiano: { audiusGenre: 'Electronic', deezerTerm: 'amapiano hits', itunesTerm: 'amapiano kabza de small' },
    Afrobeats: { audiusGenre: 'World', deezerTerm: 'afrobeats hits', itunesTerm: 'afrobeats hits' },
    'Hip-Hop': { audiusGenre: 'Hip-Hop/Rap', deezerTerm: 'hip hop hits', itunesTerm: 'hip hop hits' },
    Pop: { audiusGenre: 'Pop', deezerTerm: 'pop hits', itunesTerm: 'pop hits' },
    'R&B': { audiusGenre: 'R&B/Soul', deezerTerm: 'rnb soul hits', itunesTerm: 'rnb soul hits' },
    Electronic: { audiusGenre: 'Electronic', deezerTerm: 'electronic dance hits', itunesTerm: 'electronic dance hits' },
    Reggae: { audiusGenre: 'Reggae', deezerTerm: 'reggae dancehall hits', itunesTerm: 'reggae dancehall hits' },
  };

  const preset = map[genre] || map.All;
  const audiusUrl = preset.audiusGenre
    ? `https://api.audius.co/v1/tracks/trending?genre=${encodeURIComponent(preset.audiusGenre)}&app_name=${AUDIUS_APP_NAME}&limit=8`
    : `https://api.audius.co/v1/tracks/trending?app_name=${AUDIUS_APP_NAME}&limit=8`;

  const [deezer, audius, itunesAudio, itunesVideo, dailymotion] = await Promise.all([
    type === 'video' ? Promise.resolve([]) : fetchDeezerJsonp(preset.deezerTerm, 12),
    type === 'video'
      ? Promise.resolve([])
      : fetchJsonAbortable(audiusUrl, 3000)
          .then((json) =>
            Array.isArray(json?.data)
              ? json.data.map(mapAudiusClient).filter((t: MusicTrack | null): t is MusicTrack => Boolean(t))
              : []
          ),
    type === 'video' ? Promise.resolve([]) : fetchItunesClient(preset.itunesTerm, false, 10),
    type === 'audio' ? Promise.resolve([]) : fetchItunesClient(preset.itunesTerm, true, 6),
    type === 'audio' ? Promise.resolve([]) : fetchDailymotionClient(preset.itunesTerm, type === 'video' ? 10 : 3),
  ]);

  return {
    genre: genre in map ? genre : 'All',
    type,
    tracks: mergeTracks(type, deezer, audius, itunesAudio, [...itunesVideo, ...dailymotion]),
  };
}
