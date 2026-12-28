import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertCircle, Download, ExternalLink, Loader2, X } from 'lucide-react';
import type { MusicTrack } from '../types.ts';
import { formatDuration } from '../lib/audioExport.ts';

interface QualityOption {
  index: number;
  label: string;
  height: number;
}

interface VideoPlayerModalProps {
  track: MusicTrack;
  onDownload: (track: MusicTrack) => void;
  onClose: () => void;
}

export function VideoPlayerModal({ track, onDownload, onClose }: VideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSlow, setIsSlow] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [activeResolution, setActiveResolution] = useState<string>('');

  const isDailymotion = track.source === 'dailymotion';
  const playbackSrc = isDailymotion
    ? `/api/hls?id=${encodeURIComponent(track.id)}`
    : track.streamUrl;

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  useEffect(() => {
    if (!isLoading || errorMessage) {
      setIsSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setIsSlow(true), 4500);
    return () => window.clearTimeout(timer);
  }, [isLoading, errorMessage, retryCount]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setIsLoading(true);
    setIsSlow(false);
    setErrorMessage(null);
    setErrorDetail(null);
    setQualityOptions([]);
    setSelectedLevel(-1);
    setActiveResolution('');

    if (!isDailymotion) {
      video.src = playbackSrc;
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        // Keep demuxing on main thread to avoid blob: worker CSP blocks inside iframes/WebViews.
        enableWorker: false,
        lowLatencyMode: false,
        capLevelToPlayerSize: false,
        startFragPrefetch: true,
        maxBufferLength: 10,
        maxMaxBufferLength: 20,
        manifestLoadingTimeOut: 8000,
        manifestLoadingMaxRetry: 1,
        manifestLoadingRetryDelay: 500,
        levelLoadingTimeOut: 8000,
        levelLoadingMaxRetry: 1,
        levelLoadingRetryDelay: 500,
        fragLoadingTimeOut: 10000,
        fragLoadingMaxRetry: 1,
        fragLoadingRetryDelay: 500,
      });
      hlsRef.current = hls;

      const updateActiveLabel = (levelIdx: number) => {
        const lvl = hls.levels[levelIdx];
        if (!lvl) return;
        const height = lvl.height || Number((lvl.name || '').replace(/[^\d]/g, '')) || 0;
        if (height > 0) setActiveResolution(`${height}p`);
      };

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const levels = data.levels
          .map((lvl, index) => {
            const height = lvl.height || Number((lvl.name || '').replace(/[^\d]/g, '')) || 0;
            return {
              index,
              height,
              label: height > 0 ? `${height}p` : `Stream ${index + 1}`,
            };
          })
          .sort((a, b) => b.height - a.height);

        setQualityOptions(levels);
        // Prefer highest available stream resolution on startup
        if (levels.length > 1) {
          hls.currentLevel = levels[0].index;
          setSelectedLevel(levels[0].index);
          setActiveResolution(levels[0].label);
        } else if (levels.length === 1) {
          setActiveResolution(levels[0].label);
        }

        setIsLoading(false);
        video.play().catch(() => {
          // Autoplay may be blocked by browser policy; user can tap play.
        });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        updateActiveLabel(data.level);
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;

        const code = data.response?.code ? `HTTP ${data.response.code}` : '';
        const reason = [data.details, code].filter(Boolean).join(' · ');

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }

        hls.destroy();
        hlsRef.current = null;
        setIsLoading(false);
        setErrorMessage(
          data.response?.code === 403 && isDailymotion
            ? 'Dailymotion blocked this stream from the server right now.'
            : data.type === Hls.ErrorTypes.NETWORK_ERROR
              ? 'This video stream could not be loaded right now.'
              : 'Unable to play this video in your browser.'
        );
        setErrorDetail(reason || null);
      });

      hls.loadSource(playbackSrc);
      hls.attachMedia(video);

      return () => {
        hlsRef.current = null;
        hls.destroy();
      };
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackSrc;
      return;
    }

    setIsLoading(false);
    setErrorMessage('HLS video playback is not supported in this browser.');
  }, [isDailymotion, playbackSrc, retryCount]);

  const handleQualityChange = (nextValue: string) => {
    const levelIndex = Number(nextValue);
    setSelectedLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  };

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
              {activeResolution ? ` · ${activeResolution}` : ''}
              {' · '}
              {isDailymotion ? 'Full video (Dailymotion)' : 'MP4 30s preview'}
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

        <div className="relative bg-black aspect-video w-full">
          <video
            ref={videoRef}
            poster={track.artworkUrl || undefined}
            controls
            autoPlay
            playsInline
            onCanPlay={() => setIsLoading(false)}
            onPlaying={() => setIsLoading(false)}
            onLoadedMetadata={() => {
              const v = videoRef.current;
              if (v && v.videoHeight > 0 && !activeResolution) {
                setActiveResolution(`${v.videoHeight}p`);
              }
            }}
            onError={() => {
              if (!isDailymotion) {
                setIsLoading(false);
                setErrorMessage('Unable to play this video preview.');
              }
            }}
            className="w-full h-full object-contain"
          />

          {isLoading && !errorMessage && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white px-4 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
              <span className="text-xs font-medium text-slate-200">
                {isSlow ? 'Still connecting to video stream...' : 'Loading video...'}
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0c1a25]/95 px-6 text-center text-white">
              <AlertCircle className="w-8 h-8 text-amber-400" />
              <p className="text-sm text-slate-200 max-w-sm">{errorMessage}</p>
              {errorDetail && (
                <p className="text-[11px] text-slate-400 max-w-sm break-all">{errorDetail}</p>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setRetryCount((n) => n + 1)}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Try again
                </button>
                {isDailymotion && (
                  <a
                    href={track.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Open on Dailymotion</span>
                  </a>
                )}
              </div>
            </div>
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
            <span>{isDailymotion ? 'HD on Dailymotion' : 'View on Apple Music'}</span>
          </a>

          <div className="flex items-center gap-2">
            {isDailymotion && qualityOptions.length > 1 && (
              <select
                value={selectedLevel}
                onChange={(e) => handleQualityChange(e.target.value)}
                aria-label="Video quality"
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#1b3042] border border-slate-200 dark:border-[#2a4256] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value={-1}>Auto</option>
                {qualityOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {isDailymotion ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Done</span>
              </button>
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
    </div>
  );
}
