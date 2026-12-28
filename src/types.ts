export type TrackSource = 'audius' | 'itunes' | 'deezer' | 'dailymotion';
export type MediaKind = 'audio' | 'video';
export type SearchMediaFilter = 'all' | 'audio' | 'video';
export type AppTab = 'search' | 'charts' | 'saved' | 'downloads';

export interface MusicTrack {
  key: string; // `${source}:${id}`
  id: string;
  source: TrackSource;
  mediaKind: MediaKind;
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
  formatLabel: string; // e.g., 'MP3' | 'M4A' | 'MP4' | 'Video'
  fileExt: string; // 'mp3' | 'm4a' | 'mp4'
  streamUrl: string; // relative '/api/stream?...' or direct HTTPS URL
  downloadUrl: string; // relative '/api/download?...' or direct HTTPS URL (empty when stream-only)
  externalUrl: string;
  playCount?: number;
  isDownloadableFlag?: boolean;
}

export interface SearchResponse {
  query: string;
  type: SearchMediaFilter;
  page?: number;
  hasMore?: boolean;
  tracks: MusicTrack[];
  broadened?: boolean;
  broadenedFrom?: string;
  sources: {
    deezer: number;
    audius: number;
    itunesAudio: number;
    itunesVideo: number;
    dailymotion?: number;
  };
}

export interface ChartsResponse {
  genre: string;
  type: SearchMediaFilter;
  tracks: MusicTrack[];
}

export interface DownloadRecord {
  key: string;
  track: MusicTrack;
  format: string;
  fileName: string;
  sizeBytes?: number;
  downloadedAt: string;
}

export type InfoModalPage =
  | 'about'
  | 'faq'
  | 'dmca'
  | 'disclaimer'
  | 'privacy'
  | 'terms'
  | 'contact'
  | 'install';
