import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatDuration } from '../lib/audioExport.ts';
import { TrackArtwork } from './TrackArtwork.tsx';

interface AudioPlayerBarProps {
  track: MusicTrack;
  isPlaying: boolean;
  onPlayStateChange: (playing: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  onDownload: (track: MusicTrack) => void;
  onOpenDetail: (track: MusicTrack) => void;
  onClose: () => void;
  onError: (msg: string) => void;
  playRequestKey: number;
}

export function AudioPlayerBar({
  track,
  isPlaying,
  onPlayStateChange,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  onDownload,
  onOpenDetail,
  onClose,
  onError,
  playRequestKey,
}: AudioPlayerBarProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isMuted, setIsMuted] = useState(false);

  // Sync track source and start playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(true);
    audio.src = track.streamUrl;
    audio.load();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        onPlayStateChange(false);
        setIsBuffering(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.key, playRequestKey]);

  // Sync play/pause toggle from UI cards
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying && audio.paused) {
      audio.play().catch(() => {
        onPlayStateChange(false);
      });
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-[#24394b] bg-white/95 dark:bg-[#0e1d2a]/95 backdrop-blur-md pb-safe"
      role="region"
      aria-label="Audio player"
    >
      <audio
        ref={audioRef}
        muted={isMuted}
        preload="auto"
        onLoadStart={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => {
          setIsBuffering(false);
          onPlayStateChange(true);
        }}
        onPause={() => onPlayStateChange(false)}
        onWaiting={() => setIsBuffering(true)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => {
          if (hasNext) {
            onNext();
          } else {
            onPlayStateChange(false);
          }
        }}
        onError={() => {
          setIsBuffering(false);
          onPlayStateChange(false);
          onError('Could not load this audio stream. Try downloading or choosing another track.');
        }}
      />

      {/* Slim top interactive progress bar */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-2 flex items-center gap-3">
        <span className="hidden sm:inline text-[11px] tabular-nums text-slate-500 dark:text-slate-400 w-9 text-right">
          {formatDuration(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(currentTime, duration || 1)}
          onChange={(e) => {
            const val = Number(e.target.value);
            setCurrentTime(val);
            if (audioRef.current) audioRef.current.currentTime = val;
          }}
          aria-label="Seek track position"
          className="seek-slider flex-1 h-3"
          style={{
            background: `linear-gradient(to right, #0284c7 ${progressPct}%, rgba(148,163,184,0.3) ${progressPct}%)`,
            height: '4px',
            borderRadius: '9999px',
          }}
        />
        <span className="hidden sm:inline text-[11px] tabular-nums text-slate-500 dark:text-slate-400 w-9">
          {formatDuration(duration || track.previewDurationSec)}
        </span>
      </div>

      {/* Controls row */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        {/* Track info */}
        <button
          type="button"
          onClick={() => onOpenDetail(track)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <TrackArtwork
            src={track.artworkUrl}
            fallbackSrc={track.artworkFallbackUrl}
            alt={track.title}
            mediaKind={track.mediaKind}
            className="w-10 h-10 rounded-lg"
            iconClassName="w-5 h-5"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {track.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {track.artist}
              <span className="hidden sm:inline">
                {' · '}
                {track.isFullLength ? 'Full audio' : '30s preview'}
              </span>
            </p>
          </div>
        </button>

        {/* Playback controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a3042] disabled:opacity-35 cursor-pointer"
            aria-label="Previous track"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => onPlayStateChange(!isPlaying)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-sky-600 text-white hover:bg-sky-700 transition-colors cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a3042] disabled:opacity-35 cursor-pointer"
            aria-label="Next track"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        {/* Utility controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            className="hidden md:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a3042] cursor-pointer"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => onDownload(track)}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-sky-600 dark:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#1a3042] cursor-pointer"
            aria-label={`Download ${track.title}`}
            title="Download track"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a3042] cursor-pointer"
            aria-label="Close player"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
