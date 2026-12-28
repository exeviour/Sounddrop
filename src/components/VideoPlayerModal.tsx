import { useEffect } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatDuration } from '../lib/audioExport.ts';

interface VideoPlayerModalProps {
  track: MusicTrack;
  onDownload: (track: MusicTrack) => void;
  onClose: () => void;
}

export function VideoPlayerModal({ track, onDownload, onClose }: VideoPlayerModalProps) {
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const isEmbed = track.source === 'dailymotion';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Playing video ${track.title}`}
    >
      <div
        className="w-full max-w-3xl rounded-2xl overflow-hidden bg-white dark:bg-[#122230] border border-slate-200 dark:border-[#24394b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#223749]">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {track.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {track.artist}
              {track.durationSec > 0 ? ` · ${formatDuration(track.durationSec)}` : ''}
              {' · '}
              {isEmbed ? 'Full video (Dailymotion)' : 'MP4 30s preview'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1d3346] cursor-pointer"
            aria-label="Close video player"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-black aspect-video w-full">
          {isEmbed ? (
            <iframe
              src={track.streamUrl}
              title={track.title}
              allow="autoplay; fullscreen; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : (
            <video
              src={track.streamUrl}
              poster={track.artworkUrl || undefined}
              controls
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <a
            href={track.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400"
          >
            <ExternalLink className="w-4 h-4" />
            <span>{isEmbed ? 'Open on Dailymotion' : 'View on Apple Music'}</span>
          </a>

          {isEmbed ? (
            <a
              href={track.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Watch on Dailymotion</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onDownload(track)}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download MP4</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
