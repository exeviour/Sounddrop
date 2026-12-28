import { useEffect, useMemo, useRef } from 'react';
import type { PointerEvent } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Heart,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatDuration } from '../lib/audioExport.ts';
import { TrackArtwork } from './TrackArtwork.tsx';

export type RepeatMode = 'off' | 'all' | 'one';

interface NowPlayingModalProps {
  track: MusicTrack;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  isSaved: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  downloadProgress: number | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleSave: (track: MusicTrack) => void;
  onDownload: (track: MusicTrack) => void;
  onOpenFormats: (track: MusicTrack) => void;
  onShare: (track: MusicTrack) => void;
  onClose: () => void;
}

const BAR_COUNT = 44;

function buildWaveformBars(seedText: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    hash = Math.imul(hash ^ (i + 17), 2246822519);
    hash ^= hash >>> 13;
    const raw = ((hash >>> 0) % 100) / 100;
    // Gently shape envelope so edges taper like a real mastered track waveform.
    const pos = i / (BAR_COUNT - 1);
    const envelope = 0.45 + 0.55 * Math.sin(pos * Math.PI);
    const height = Math.round((0.26 + raw * 0.74) * envelope * 100);
    bars.push(Math.max(20, Math.min(100, height)));
  }
  return bars;
}

export function NowPlayingModal({
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  isSaved,
  hasPrev,
  hasNext,
  shuffleEnabled,
  repeatMode,
  downloadProgress,
  onTogglePlay,
  onSeek,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onToggleSave,
  onDownload,
  onOpenFormats,
  onShare,
  onClose,
}: NowPlayingModalProps) {
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const effectiveDuration = duration > 0 ? duration : track.previewDurationSec || 1;
  const progressRatio = Math.max(0, Math.min(1, currentTime / effectiveDuration));
  const bars = useMemo(() => buildWaveformBars(track.key), [track.key]);

  const isDownloading = downloadProgress !== null && downloadProgress < 100;
  const isDone = downloadProgress === 100;

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const seekFromClientX = (clientX: number) => {
    const el = waveformRef.current;
    if (!el || effectiveDuration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * effectiveDuration);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    seekFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const sourceLabel =
    track.source === 'audius'
      ? 'Full track · Audius'
      : track.source === 'deezer'
        ? '30s preview · Deezer'
        : '30s preview · Apple Music';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-100 dark:bg-[#08131d] now-playing-enter"
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing ${track.title}`}
    >
      {/* Ambient blurred album backdrop painted dynamically from current artwork */}
      {track.artworkUrl && (
        <img
          src={track.artworkUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-30 dark:opacity-40"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-100/80 via-slate-100/80 to-white/95 dark:from-[#091622]/75 dark:via-[#0b1925]/75 dark:to-[#060f17]/95"
      />

      {/* Content shell */}
      <div className="relative z-10 flex flex-col justify-between w-full max-w-2xl mx-auto h-full px-5 sm:px-8 pt-safe pb-safe overflow-y-auto">
        {/* Top bar */}
        <div className="h-14 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Minimize player"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <div className="min-w-0 text-center">
            <p className="text-[11px] font-medium tracking-wide text-slate-500 dark:text-slate-400">
              Now playing
            </p>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[200px] sm:max-w-xs mx-auto">
              {track.album || 'Single'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenFormats(track)}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-700 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Track details and download formats"
          >
            <MoreHorizontal className="w-6 h-6" />
          </button>
        </div>

        {/* Centerpiece Artwork Stage: Sleeve + Peeking Spinning Vinyl Disc */}
        <div className="my-auto py-4 sm:py-6 flex flex-col items-center">
          <div className="relative flex items-center justify-center w-[min(60vw,256px)] sm:w-[276px] aspect-square">
            {/* Vinyl record peeking out to the right while playing */}
            <div
              aria-hidden="true"
              className={`absolute top-[4%] bottom-[4%] w-[92%] rounded-full transition-transform duration-500 ease-out shadow-2xl ${
                isPlaying ? 'translate-x-[22%]' : 'translate-x-[5%]'
              }`}
              style={{
                background:
                  'radial-gradient(circle at center, #0c1a25 0%, #0c1a25 18%, #1e293b 19%, #0b1220 22%, #182332 32%, #0a1019 42%, #162230 56%, #0b1220 70%, #1c2b3d 84%, #091018 100%)',
              }}
            >
              <div
                className={`w-full h-full rounded-full relative flex items-center justify-center ${
                  isPlaying ? 'vinyl-spin' : 'vinyl-spin-paused'
                }`}
              >
                {/* Specular vinyl sheen */}
                <div
                  className="absolute inset-0 rounded-full opacity-35"
                  style={{
                    background:
                      'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.22) 32deg, transparent 68deg, transparent 180deg, rgba(255,255,255,0.18) 210deg, transparent 250deg)',
                  }}
                />
                {/* Center label ring mirroring album art */}
                <div className="w-[34%] h-[34%] rounded-full overflow-hidden border-2 border-slate-900 bg-sky-700 flex items-center justify-center">
                  {track.artworkUrl && (
                    <img
                      src={track.artworkUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute w-3.5 h-3.5 rounded-full bg-[#0c1a25] border border-slate-700" />
                </div>
              </div>
            </div>

            {/* Album Sleeve */}
            <div
              className={`relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-2xl shadow-black/35 border border-white/25 dark:border-white/10 transition-transform duration-300 ease-out ${
                isPlaying ? 'scale-100 -translate-x-[12%]' : 'scale-[0.96] translate-x-0'
              }`}
            >
              <TrackArtwork
                src={track.artworkUrl}
                fallbackSrc={track.artworkFallbackUrl}
                alt={`${track.title} artwork`}
                mediaKind={track.mediaKind}
                className="w-full h-full rounded-none"
                iconClassName="w-16 h-16"
              />
            </div>
          </div>

          <p className="mt-5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {sourceLabel}
          </p>
        </div>

        {/* Lower Controls Dock */}
        <div className="shrink-0 space-y-5 pb-3">
          {/* Title, Artist & Save Heart */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-slate-900 dark:text-white line-clamp-2 text-balance">
                {track.title}
              </h2>
              <p className="mt-1 text-base font-medium text-slate-600 dark:text-slate-300 truncate">
                {track.artist}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleSave(track)}
              className={`min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                isSaved
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              aria-label={isSaved ? 'Remove from saved library' : 'Save to library'}
            >
              <Heart className={`w-6 h-6 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Interactive Waveform Scrubber */}
          <div>
            <div
              ref={waveformRef}
              role="slider"
              tabIndex={0}
              aria-label="Seek track position"
              aria-valuemin={0}
              aria-valuemax={Math.round(effectiveDuration)}
              aria-valuenow={Math.round(currentTime)}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeek(Math.min(effectiveDuration, currentTime + 5));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
              }}
              className="h-12 flex items-center gap-[3px] cursor-pointer touch-none select-none"
            >
              {bars.map((heightPct, idx) => {
                const barPos = idx / (BAR_COUNT - 1);
                const isPlayed = barPos <= progressRatio;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={`flex-1 rounded-full transition-colors duration-100 ${
                      isPlayed
                        ? 'bg-sky-600 dark:bg-sky-400'
                        : 'bg-slate-300/90 dark:bg-white/20'
                    }`}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{formatDuration(currentTime)}</span>
              <span>{formatDuration(duration || track.previewDurationSec)}</span>
            </div>
          </div>

          {/* Primary Transport Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-pressed={shuffleEnabled}
              aria-label={shuffleEnabled ? 'Disable shuffle' : 'Enable shuffle'}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                shuffleEnabled
                  ? 'text-sky-600 dark:text-sky-400 bg-sky-500/10'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              aria-label="Previous track"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <SkipBack className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 flex items-center justify-center rounded-full bg-slate-900 dark:bg-white text-white dark:text-[#0c1a25] shadow-xl hover:scale-[1.04] active:scale-[0.97] transition-transform cursor-pointer"
            >
              {isBuffering ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext && repeatMode !== 'all'}
              aria-label="Next track"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full text-slate-900 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <SkipForward className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode}`}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                repeatMode !== 'off'
                  ? 'text-sky-600 dark:text-sky-400 bg-sky-500/10'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Utility Actions: Download, Formats, Share */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onDownload(track)}
              disabled={isDownloading}
              className="min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-80 tabular-nums"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{downloadProgress && downloadProgress > 0 ? `${downloadProgress}%` : 'Saving...'}</span>
                </>
              ) : isDone ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download {track.formatLabel}</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onOpenFormats(track)}
                className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Formats</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(track)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Share track"
              >
                <Share2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
