import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Share2,
  X,
} from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatCompactCount, formatDuration } from '../lib/audioExport.ts';
import { TrackArtwork } from './TrackArtwork.tsx';

interface TrackDetailModalProps {
  track: MusicTrack;
  isCurrent: boolean;
  isPlaying: boolean;
  isSaved: boolean;
  downloadProgress: number | null;
  onPlay: (track: MusicTrack) => void;
  onDownloadOriginal: (track: MusicTrack) => void;
  onDownloadWav: (track: MusicTrack) => Promise<void>;
  onToggleSave: (track: MusicTrack) => void;
  onShare: (track: MusicTrack) => void;
  onClose: () => void;
}

export function TrackDetailModal({
  track,
  isCurrent,
  isPlaying,
  isSaved,
  downloadProgress,
  onPlay,
  onDownloadOriginal,
  onDownloadWav,
  onToggleSave,
  onShare,
  onClose,
}: TrackDetailModalProps) {
  const [wavProgress, setWavProgress] = useState<number | null>(null);
  const [wavError, setWavError] = useState('');

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const handleWavClick = async () => {
    setWavError('');
    setWavProgress(5);
    try {
      await onDownloadWav(track);
      setWavProgress(100);
      setTimeout(() => setWavProgress(null), 2400);
    } catch {
      setWavProgress(null);
      setWavError('WAV conversion failed for this track. Try the original audio download above.');
    }
  };

  const isDownloading = downloadProgress !== null && downloadProgress < 100;
  const isDone = downloadProgress === 100;
  const playsLabel = formatCompactCount(track.playCount);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${track.title} details and download options`}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#132433] border border-slate-200 dark:border-[#24394b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-3" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Track details
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1d3346] cursor-pointer"
            aria-label="Close track details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Artwork & track summary */}
        <div className="px-5 pb-5 flex items-start gap-4">
          <TrackArtwork
            src={track.artworkUrl}
            fallbackSrc={track.artworkFallbackUrl}
            alt={`${track.title} artwork`}
            mediaKind={track.mediaKind}
            className={
              track.mediaKind === 'video'
                ? 'w-28 h-20 rounded-xl'
                : 'w-24 h-24 rounded-xl'
            }
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold leading-tight text-slate-900 dark:text-slate-50">
              {track.title}
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
              {track.artist}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {[
                track.genre,
                track.releaseYear,
                formatDuration(track.durationSec),
                playsLabel,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        {/* Quick actions */}
        <div className="px-5 pb-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onPlay(track)}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#1e3345] hover:bg-slate-200 dark:hover:bg-[#254057] text-slate-900 dark:text-sky-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isCurrent && isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>{track.mediaKind === 'video' ? 'Watch Video' : 'Play Audio'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(track)}
            className={`min-h-[44px] px-4 rounded-xl border text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isSaved
                ? 'border-sky-500/50 bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-[#2a4256] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1d3346]'
            }`}
            aria-label={isSaved ? 'Remove from saved' : 'Save track'}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(track)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-[#2a4256] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1d3346] cursor-pointer"
            aria-label="Share track"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {/* Download formats */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-[#223749] space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {track.source === 'dailymotion' ? 'Video playback' : 'Download formats'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {track.source === 'dailymotion'
                ? 'Full-length music video streamed via Dailymotion.'
                : track.isFullLength
                  ? 'Full-length audio stream provided by Audius.'
                  : track.source === 'deezer'
                    ? '30-second MP3 preview stream provided by Deezer.'
                    : 'Official 30-second preview stream provided by Apple Music.'}
            </p>
          </div>

          {track.source === 'dailymotion' ? (
            <button
              type="button"
              onClick={() => onPlay(track)}
              className="w-full p-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="text-left min-w-0">
                <p className="text-sm font-semibold">Watch full video in SoundDrop</p>
                <p className="text-xs text-sky-100">
                  {track.durationSec > 0 ? `Duration · ${formatDuration(track.durationSec)}` : 'Full video stream'} · streaming only (no direct MP4 file)
                </p>
              </div>
              <Play className="w-4 h-4 fill-current shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDownloadOriginal(track)}
              disabled={isDownloading}
              className="w-full p-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-wait"
            >
              <div className="text-left min-w-0">
                <p className="text-sm font-semibold">
                  {track.mediaKind === 'video'
                    ? 'MP4 Music Video'
                    : `${track.formatLabel} Audio (Original)`}
                </p>
                <p className="text-xs text-sky-100">
                  {track.isFullLength
                    ? `Full track · ${formatDuration(track.durationSec)}`
                    : '30-second preview · fast download'}
                </p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                {isDownloading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {downloadProgress && downloadProgress > 0 ? `${downloadProgress}%` : '...'}
                  </>
                ) : isDone ? (
                  <>
                    <Check className="w-4 h-4" />
                    Saved
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Save
                  </>
                )}
              </span>
            </button>
          )}

          {track.mediaKind === 'audio' && (
            <button
              type="button"
              onClick={handleWavClick}
              disabled={wavProgress !== null && wavProgress < 100}
              className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-[#1a2e40] hover:bg-slate-200/80 dark:hover:bg-[#223a50] border border-slate-200 dark:border-[#2a4256] text-slate-900 dark:text-slate-100 flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:cursor-wait"
            >
              <div className="text-left min-w-0">
                <p className="text-sm font-semibold">WAV Audio (Uncompressed 16-bit)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Converted directly in your browser · larger file size
                </p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 text-sm font-medium text-sky-700 dark:text-sky-300 tabular-nums">
                {wavProgress !== null && wavProgress < 100 ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Converting...
                  </>
                ) : wavProgress === 100 ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    Saved
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    WAV
                  </>
                )}
              </span>
            </button>
          )}

          {wavError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{wavError}</p>
          )}
        </div>

        {/* Metadata footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-[#223749] flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 pb-safe">
          <span className="truncate">Album: {track.album || 'Single'}</span>
          <a
            href={track.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Source page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
