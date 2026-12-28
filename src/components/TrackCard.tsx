import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Share2,
} from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatDuration } from '../lib/audioExport.ts';
import { TrackArtwork } from './TrackArtwork.tsx';

interface TrackCardProps {
  track: MusicTrack;
  rank?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isSaved: boolean;
  downloadProgress: number | null; // null = idle, 0..99 = active, 100 = done
  onPlay: (track: MusicTrack) => void;
  onDownload: (track: MusicTrack) => void;
  onOpenDetail: (track: MusicTrack) => void;
  onToggleSave: (track: MusicTrack) => void;
  onShare: (track: MusicTrack) => void;
  onCopyLink: (track: MusicTrack) => void;
}

export function TrackCard({
  track,
  rank,
  isCurrent,
  isPlaying,
  isSaved,
  downloadProgress,
  onPlay,
  onDownload,
  onOpenDetail,
  onToggleSave,
  onShare,
  onCopyLink,
}: TrackCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const isDownloading = downloadProgress !== null && downloadProgress < 100;
  const isDone = downloadProgress === 100;

  return (
    <article
      className={`group rounded-2xl bg-white dark:bg-[#142534] border transition-colors ${
        isCurrent
          ? 'border-sky-500/70 dark:border-sky-400/60'
          : 'border-slate-200 dark:border-[#23384a] hover:border-slate-300 dark:hover:border-[#2f4b63]'
      }`}
    >
      {/* Top clickable row: artwork + title + unboxed metadata + chevron */}
      <div className="p-4 flex items-center gap-3.5">
        {typeof rank === 'number' && (
          <span className="w-6 text-center text-sm font-semibold tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            {rank}
          </span>
        )}

        <button
          type="button"
          onClick={() => onOpenDetail(track)}
          className="shrink-0 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-sky-500"
          aria-label={`View details for ${track.title}`}
        >
          <TrackArtwork
            src={track.artworkUrl}
            fallbackSrc={track.artworkFallbackUrl}
            alt={`${track.title} by ${track.artist}`}
            mediaKind={track.mediaKind}
            className={
              track.mediaKind === 'video'
                ? 'w-[92px] h-[68px] rounded-lg'
                : 'w-[74px] h-[74px] rounded-lg'
            }
          />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpenDetail(track)}
            className="text-left w-full cursor-pointer"
          >
            <h3 className="font-display text-[15px] sm:text-base font-semibold leading-snug text-slate-900 dark:text-slate-50 line-clamp-2 group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
              {track.title}
            </h3>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 truncate">
              {track.artist}
            </p>
          </button>

          {/* Clean unboxed metadata row with typographic separators */}
          <div className="mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {formatDuration(track.durationSec)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{track.formatLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{track.isFullLength ? 'Full track' : '30s preview'}</span>
            <span aria-hidden="true" className="hidden sm:inline">
              |
            </span>
            <button
              type="button"
              onClick={() => onShare(track)}
              className="inline-flex items-center justify-center p-1 -m-1 text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors cursor-pointer"
              aria-label={`Share ${track.title}`}
              title="Share track"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(track)}
          className="min-w-[36px] min-h-[44px] flex items-center justify-center text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 transition-colors cursor-pointer shrink-0"
          aria-label={`More formats and details for ${track.title}`}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Hairline divider + Play / Download / overflow action row */}
      <div className="px-4 py-3 border-t border-slate-100 dark:border-[#213547] flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onPlay(track)}
          className={`flex-1 min-h-[42px] px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            isCurrent && isPlaying
              ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-400/40'
              : 'bg-slate-100 dark:bg-[#1e3345] text-slate-800 dark:text-sky-200 border border-slate-200 dark:border-[#2c465c] hover:bg-slate-200/80 dark:hover:bg-[#253f55]'
          }`}
        >
          {isCurrent && isPlaying ? (
            <>
              <Pause className="w-4 h-4 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>{track.mediaKind === 'video' ? 'Watch' : 'Play'}</span>
            </>
          )}
        </button>

        {track.source === 'dailymotion' ? (
          <a
            href={track.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[42px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap bg-sky-600 text-white hover:bg-sky-700"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open Video</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onDownload(track)}
            disabled={isDownloading}
            className={`flex-1 min-h-[42px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:cursor-wait ${
              isDone
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-sky-600 text-white hover:bg-sky-700 active:scale-[0.99]'
            }`}
          >
            {isDownloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="tabular-nums">
                  {downloadProgress && downloadProgress > 0 ? `${downloadProgress}%` : 'Saving...'}
                </span>
              </>
            ) : isDone ? (
              <>
                <Check className="w-4 h-4" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download</span>
              </>
            )}
          </button>
        )}

        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1e3345] transition-colors cursor-pointer"
            aria-label={`More options for ${track.title}`}
            aria-expanded={menuOpen}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 bottom-full mb-2 w-52 rounded-xl bg-white dark:bg-[#182d3f] border border-slate-200 dark:border-[#2c465c] shadow-xl py-1.5 z-20"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenDetail(track);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#223c52] flex items-center gap-2.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-400" />
                <span>Formats &amp; details</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleSave(track);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#223c52] flex items-center gap-2.5 cursor-pointer"
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? 'fill-sky-500 text-sky-500' : 'text-slate-400'}`}
                />
                <span>{isSaved ? 'Remove from saved' : 'Save to library'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onCopyLink(track);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#223c52] flex items-center gap-2.5 cursor-pointer"
              >
                <Link2 className="w-4 h-4 text-slate-400" />
                <span>Copy track link</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onShare(track);
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#223c52] flex items-center gap-2.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-slate-400" />
                <span>Share track</span>
              </button>
              <a
                href={track.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#223c52] flex items-center gap-2.5"
              >
                <ExternalLink className="w-4 h-4 text-slate-400" />
                <span>
                  Open on{' '}
                  {track.source === 'audius'
                    ? 'Audius'
                    : track.source === 'deezer'
                      ? 'Deezer'
                      : track.source === 'dailymotion'
                        ? 'Dailymotion'
                        : 'Apple Music'}
                </span>
              </a>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
