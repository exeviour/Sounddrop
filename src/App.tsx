import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BarChart2,
  Bookmark,
  Download,
  Loader2,
  Music2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppTab,
  ChartsResponse,
  DownloadRecord,
  InfoModalPage,
  MusicTrack,
  SearchMediaFilter,
  SearchResponse,
} from './types.ts';
import {
  downloadTrackAsWav,
  downloadTrackStream,
  formatBytes,
} from './lib/audioExport.ts';
import { Header } from './components/Header.tsx';
import { TrackCard } from './components/TrackCard.tsx';
import { AudioPlayerBar } from './components/AudioPlayerBar.tsx';
import type { AudioProgressState } from './components/AudioPlayerBar.tsx';
import { NowPlayingModal } from './components/NowPlayingModal.tsx';
import type { RepeatMode } from './components/NowPlayingModal.tsx';
import { VideoPlayerModal } from './components/VideoPlayerModal.tsx';
import { TrackDetailModal } from './components/TrackDetailModal.tsx';
import { InfoModal } from './components/InfoModal.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import { fetchChartsDirect, searchMusicDirect } from './lib/clientFallbackApi.ts';

const STORAGE_THEME = 'sounddrop-theme';
const STORAGE_SAVED = 'sounddrop-saved';
const STORAGE_DOWNLOADS = 'sounddrop-downloads';
const STORAGE_RECENT = 'sounddrop-recent';

const CHART_GENRES = [
  'All',
  'Zimdancehall',
  'Amapiano',
  'Afrobeats',
  'Hip-Hop',
  'Pop',
  'R&B',
  'Electronic',
  'Reggae',
];
const POPULAR_SEARCHES = ['Winky D', 'Jah Prayzah', 'Blot Zimdancehall', 'Amapiano Hits'];

const FOOTER_LINKS: { id: Exclude<InfoModalPage, 'install'>; label: string }[] = [
  { id: 'about', label: 'About' },
  { id: 'faq', label: 'FAQ' },
  { id: 'dmca', label: 'DMCA' },
  { id: 'disclaimer', label: 'Disclaimer' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'terms', label: 'Terms' },
  { id: 'contact', label: 'Contact' },
];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME) !== 'light';
    } catch {
      return true;
    }
  });

  const [activeTab, setActiveTab] = useState<AppTab>('search');
  const [queryInput, setQueryInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<SearchMediaFilter>('all');
  const [fullLengthOnly, setFullLengthOnly] = useState(false);

  const [searchTracks, setSearchTracks] = useState<MusicTrack[]>([]);
  const [searchBroadened, setSearchBroadened] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [chartGenre, setChartGenre] = useState('All');
  const [chartTracks, setChartTracks] = useState<MusicTrack[]>([]);
  const [isLoadingCharts, setIsLoadingCharts] = useState(false);
  const [chartsError, setChartsError] = useState('');

  const [savedTracks, setSavedTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_SAVED, [])
  );
  const [downloadHistory, setDownloadHistory] = useState<DownloadRecord[]>(() =>
    readJsonStorage<DownloadRecord[]>(STORAGE_DOWNLOADS, [])
  );
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readJsonStorage<string[]>(STORAGE_RECENT, [])
  );

  // Player state
  const [currentAudio, setCurrentAudio] = useState<MusicTrack | null>(null);
  const [playbackQueue, setPlaybackQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playRequestKey, setPlayRequestKey] = useState(0);
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState(false);
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [audioProgress, setAudioProgress] = useState<AudioProgressState>({
    currentTime: 0,
    duration: 0,
    isBuffering: false,
  });
  const [seekTarget, setSeekTarget] = useState<{ time: number; seq: number } | null>(null);
  const [activeVideo, setActiveVideo] = useState<MusicTrack | null>(null);

  // Track detail & info modals
  const [detailTrack, setDetailTrack] = useState<MusicTrack | null>(null);
  const [infoPage, setInfoPage] = useState<InfoModalPage | null>(null);

  // Download progress keyed by track.key
  const [downloadProgressMap, setDownloadProgressMap] = useState<Record<string, number>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsTopRef = useRef<HTMLElement | null>(null);
  const searchCacheRef = useRef<Map<string, SearchResponse>>(new Map());
  const chartsCacheRef = useRef<Map<string, ChartsResponse>>(new Map());
  const searchAbortRef = useRef<AbortController | null>(null);
  const chartsAbortRef = useRef<AbortController | null>(null);
  const overlayStackRef = useRef<Array<'now-playing' | 'video' | 'detail' | 'info'>>([]);
  const suppressPopStateRef = useRef(0);
  const { isInstallable, isInstalled, isIOS, install: triggerPwaInstall } = usePWAInstall();

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const pushOverlayHistory = useCallback((overlay: 'now-playing' | 'video' | 'detail' | 'info') => {
    const stack = overlayStackRef.current;
    if (stack[stack.length - 1] === overlay) return;
    stack.push(overlay);
    try {
      window.history.pushState({ ...(window.history.state || {}), sdOverlay: overlay }, '');
    } catch {
      // Ignore restricted history environments
    }
  }, []);

  const popOverlayHistory = useCallback((overlay: 'now-playing' | 'video' | 'detail' | 'info') => {
    const stack = overlayStackRef.current;
    if (stack.length > 0 && stack[stack.length - 1] === overlay) {
      stack.pop();
      suppressPopStateRef.current += 1;
      try {
        window.history.back();
      } catch {
        suppressPopStateRef.current = Math.max(0, suppressPopStateRef.current - 1);
      }
      return;
    }
    const idx = stack.lastIndexOf(overlay);
    if (idx !== -1) {
      stack.splice(idx, 1);
    }
  }, []);

  const openNowPlaying = useCallback(() => {
    setIsNowPlayingOpen(true);
    pushOverlayHistory('now-playing');
  }, [pushOverlayHistory]);

  const closeNowPlaying = useCallback(() => {
    setIsNowPlayingOpen(false);
    popOverlayHistory('now-playing');
  }, [popOverlayHistory]);

  const openVideo = useCallback(
    (track: MusicTrack) => {
      setActiveVideo(track);
      pushOverlayHistory('video');
    },
    [pushOverlayHistory]
  );

  const closeVideo = useCallback(() => {
    setActiveVideo(null);
    popOverlayHistory('video');
  }, [popOverlayHistory]);

  const openDetail = useCallback(
    (track: MusicTrack) => {
      setDetailTrack(track);
      pushOverlayHistory('detail');
    },
    [pushOverlayHistory]
  );

  const closeDetail = useCallback(() => {
    setDetailTrack(null);
    popOverlayHistory('detail');
  }, [popOverlayHistory]);

  const openInfo = useCallback(
    (page: InfoModalPage) => {
      setInfoPage(page);
      pushOverlayHistory('info');
    },
    [pushOverlayHistory]
  );

  const closeInfo = useCallback(() => {
    setInfoPage(null);
    popOverlayHistory('info');
  }, [popOverlayHistory]);

  useEffect(() => {
    const handlePopState = () => {
      if (suppressPopStateRef.current > 0) {
        suppressPopStateRef.current -= 1;
        return;
      }
      const popped = overlayStackRef.current.pop();
      if (!popped) return;
      if (popped === 'detail') {
        setDetailTrack(null);
      } else if (popped === 'video') {
        setActiveVideo(null);
      } else if (popped === 'info') {
        setInfoPage(null);
      } else if (popped === 'now-playing') {
        setIsNowPlayingOpen(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Persist user lists locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED, JSON.stringify(savedTracks));
    } catch {
      // ignore
    }
  }, [savedTracks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DOWNLOADS, JSON.stringify(downloadHistory));
    } catch {
      // ignore
    }
  }, [downloadHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RECENT, JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  const savedKeys = useMemo(
    () => new Set(savedTracks.map((t) => t.key)),
    [savedTracks]
  );

  // Fetch charts with session cache, cancellation, and fast direct fallback
  const fetchCharts = useCallback(async (genre: string, filter: SearchMediaFilter) => {
    const cacheKey = `${filter}:${genre.toLowerCase()}`;
    const cached = chartsCacheRef.current.get(cacheKey);
    if (cached) {
      setChartsError('');
      setChartTracks(cached.tracks || []);
      setIsLoadingCharts(false);
      return;
    }

    chartsAbortRef.current?.abort();
    const controller = new AbortController();
    chartsAbortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    setIsLoadingCharts(true);
    setChartsError('');
    try {
      const res = await fetch(
        `/api/charts?genre=${encodeURIComponent(genre)}&type=${encodeURIComponent(filter)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = (await res.json()) as ChartsResponse;
        if (chartsAbortRef.current === controller) {
          chartsCacheRef.current.set(cacheKey, data);
          setChartTracks(data.tracks || []);
        }
        return;
      }
      const fallback = await fetchChartsDirect(genre, filter);
      if (chartsAbortRef.current === controller) {
        chartsCacheRef.current.set(cacheKey, fallback);
        setChartTracks(fallback.tracks || []);
      }
    } catch {
      clearTimeout(timeoutId);
      if (chartsAbortRef.current !== controller) return;
      try {
        const fallback = await fetchChartsDirect(genre, filter);
        if (chartsAbortRef.current === controller) {
          chartsCacheRef.current.set(cacheKey, fallback);
          setChartTracks(fallback.tracks || []);
        }
      } catch {
        setChartsError('Could not load charts right now. Check your connection and try again.');
      }
    } finally {
      clearTimeout(timeoutId);
      if (chartsAbortRef.current === controller) setIsLoadingCharts(false);
    }
  }, []);

  // Load initial trending tracks so the landing experience is immediately populated and playable
  useEffect(() => {
    fetchCharts('All', 'all');
  }, [fetchCharts]);

  // Perform search with instant session cache, pagination, request cancellation, and fast direct fallback
  const runSearch = useCallback(
    async (rawTerm: string, filter: SearchMediaFilter = mediaFilter, page = 1) => {
      const term = rawTerm.trim();
      if (!term) return;
      const targetPage = Math.max(1, Math.min(page, 10));

      setQueryInput(term);
      setSubmittedQuery(term);
      setSearchPage(targetPage);
      setActiveTab('search');
      setSearchError('');

      if (targetPage === 1) {
        setRecentSearches((prev) => {
          const next = [term, ...prev.filter((item) => item.toLowerCase() !== term.toLowerCase())];
          return next.slice(0, 6);
        });
      }

      const cacheKey = `${filter}:${targetPage}:${term.toLowerCase()}`;
      const cached = searchCacheRef.current.get(cacheKey);
      if (cached) {
        searchAbortRef.current?.abort();
        setSearchTracks(cached.tracks || []);
        setSearchBroadened(Boolean(cached.broadened));
        setSearchHasMore(Boolean(cached.hasMore));
        setIsSearching(false);
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const timeoutId = setTimeout(() => controller.abort(), 4500);

      setIsSearching(true);
      setSearchBroadened(false);

      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(term)}&type=${encodeURIComponent(filter)}&page=${targetPage}`,
          { signal: controller.signal }
        );
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = (await res.json()) as SearchResponse;
          if (searchAbortRef.current === controller) {
            if (data.tracks?.length) searchCacheRef.current.set(cacheKey, data);
            setSearchTracks(data.tracks || []);
            setSearchBroadened(Boolean(data.broadened));
            setSearchHasMore(Boolean(data.hasMore));
          }
          return;
        }
        const fallback = await searchMusicDirect(term, filter, targetPage);
        if (searchAbortRef.current === controller) {
          if (fallback.tracks?.length) searchCacheRef.current.set(cacheKey, fallback);
          setSearchTracks(fallback.tracks || []);
          setSearchBroadened(Boolean(fallback.broadened));
          setSearchHasMore(Boolean(fallback.hasMore));
        }
      } catch {
        clearTimeout(timeoutId);
        if (searchAbortRef.current !== controller) return;
        try {
          const fallback = await searchMusicDirect(term, filter, targetPage);
          if (searchAbortRef.current === controller) {
            if (fallback.tracks?.length) searchCacheRef.current.set(cacheKey, fallback);
            setSearchTracks(fallback.tracks || []);
            setSearchBroadened(Boolean(fallback.broadened));
            setSearchHasMore(Boolean(fallback.hasMore));
          }
        } catch {
          setSearchError('Search is temporarily unavailable. Please try again.');
        }
      } finally {
        clearTimeout(timeoutId);
        if (searchAbortRef.current === controller) setIsSearching(false);
      }
    },
    [mediaFilter]
  );

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim()) {
      searchInputRef.current?.focus();
      return;
    }
    runSearch(queryInput, mediaFilter);
  };

  const handleFilterChange = (nextFilter: SearchMediaFilter) => {
    setMediaFilter(nextFilter);
    if (activeTab === 'search' && submittedQuery) {
      runSearch(submittedQuery, nextFilter);
    } else if (activeTab === 'charts' || !submittedQuery) {
      fetchCharts(chartGenre, nextFilter);
    }
  };

  const handleGenreChange = (genre: string) => {
    setChartGenre(genre);
    fetchCharts(genre, mediaFilter);
  };

  const visibleSearchTracks = useMemo(
    () => (fullLengthOnly ? searchTracks.filter((t) => t.isFullLength) : searchTracks),
    [searchTracks, fullLengthOnly]
  );

  const visibleChartTracks = useMemo(
    () => (fullLengthOnly ? chartTracks.filter((t) => t.isFullLength) : chartTracks),
    [chartTracks, fullLengthOnly]
  );

  const getCurrentViewAudioList = useCallback(() => {
    let sourceList: MusicTrack[];
    if (activeTab === 'saved') sourceList = savedTracks;
    else if (activeTab === 'downloads') sourceList = downloadHistory.map((d) => d.track);
    else if (activeTab === 'charts' || !submittedQuery) sourceList = visibleChartTracks;
    else sourceList = visibleSearchTracks;
    return sourceList.filter((t) => t.mediaKind === 'audio');
  }, [activeTab, savedTracks, downloadHistory, visibleChartTracks, visibleSearchTracks, submittedQuery]);

  const handlePlay = (track: MusicTrack) => {
    if (track.mediaKind === 'video') {
      setIsPlaying(false);
      openVideo(track);
      return;
    }

    if (currentAudio?.key === track.key) {
      setIsPlaying((prev) => !prev);
      return;
    }

    const viewList = getCurrentViewAudioList();
    const nextQueue = viewList.some((t) => t.key === track.key)
      ? viewList
      : [track, ...viewList.filter((t) => t.key !== track.key)];
    setPlaybackQueue(nextQueue);
    setCurrentAudio(track);
    setIsPlaying(true);
    setPlayRequestKey((k) => k + 1);
  };

  // Active playlist for Prev / Next buttons (locked to the list playback started from)
  const activePlaylist = useMemo(
    () => (playbackQueue.length > 0 ? playbackQueue : getCurrentViewAudioList()),
    [playbackQueue, getCurrentViewAudioList]
  );

  const currentIdx = currentAudio
    ? activePlaylist.findIndex((t) => t.key === currentAudio.key)
    : -1;

  const hasPrev =
    audioProgress.currentTime > 3 ||
    currentIdx > 0 ||
    (activePlaylist.length > 1 && (repeatMode === 'all' || shuffleEnabled));

  const hasNext =
    (currentIdx >= 0 && currentIdx < activePlaylist.length - 1) ||
    (activePlaylist.length > 1 && (repeatMode === 'all' || shuffleEnabled));

  const handlePrevTrack = () => {
    if (audioProgress.currentTime > 3) {
      setSeekTarget((prev) => ({ time: 0, seq: (prev?.seq ?? 0) + 1 }));
      return;
    }
    if (currentIdx > 0) {
      const prev = activePlaylist[currentIdx - 1];
      setCurrentAudio(prev);
      setIsPlaying(true);
      setPlayRequestKey((k) => k + 1);
    } else if ((repeatMode === 'all' || shuffleEnabled) && activePlaylist.length > 1) {
      setCurrentAudio(activePlaylist[activePlaylist.length - 1]);
      setIsPlaying(true);
      setPlayRequestKey((k) => k + 1);
    }
  };

  const handleNextTrack = () => {
    if (activePlaylist.length === 0) return;
    if (shuffleEnabled && activePlaylist.length > 1) {
      let randomIdx = Math.floor(Math.random() * activePlaylist.length);
      if (randomIdx === currentIdx) {
        randomIdx = (randomIdx + 1) % activePlaylist.length;
      }
      setCurrentAudio(activePlaylist[randomIdx]);
      setIsPlaying(true);
      setPlayRequestKey((k) => k + 1);
      return;
    }
    if (currentIdx >= 0 && currentIdx < activePlaylist.length - 1) {
      const next = activePlaylist[currentIdx + 1];
      setCurrentAudio(next);
      setIsPlaying(true);
      setPlayRequestKey((k) => k + 1);
    } else if (repeatMode === 'all' && activePlaylist.length > 0) {
      setCurrentAudio(activePlaylist[0]);
      setIsPlaying(true);
      setPlayRequestKey((k) => k + 1);
    }
  };

  const handleCycleRepeat = () => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  const handleSeek = useCallback((timeSec: number) => {
    setSeekTarget((prev) => ({ time: timeSec, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const recordDownload = useCallback((track: MusicTrack, format: string, fileName: string, sizeBytes?: number) => {
    const entry: DownloadRecord = {
      key: `${track.key}:${format}:${Date.now()}`,
      track,
      format,
      fileName,
      sizeBytes,
      downloadedAt: new Date().toISOString(),
    };
    setDownloadHistory((prev) => [entry, ...prev].slice(0, 40));
  }, []);

  const handleDownload = useCallback(
    async (track: MusicTrack) => {
      if (track.source === 'dailymotion' || !track.downloadUrl) {
        openVideo(track);
        showToast('Streaming full video via Dailymotion.');
        return;
      }
      if (
        downloadProgressMap[track.key] !== undefined &&
        downloadProgressMap[track.key] < 100
      ) {
        return;
      }

      setDownloadProgressMap((prev) => ({ ...prev, [track.key]: 5 }));
      try {
        const result = await downloadTrackStream(track, (pct) => {
          setDownloadProgressMap((prev) => ({ ...prev, [track.key]: pct }));
        });
        recordDownload(track, track.formatLabel, result.fileName, result.sizeBytes);
        showToast(`Downloaded ${result.fileName}`);
        setTimeout(() => {
          setDownloadProgressMap((prev) => {
            const copy = { ...prev };
            delete copy[track.key];
            return copy;
          });
        }, 2800);
      } catch {
        setDownloadProgressMap((prev) => {
          const copy = { ...prev };
          delete copy[track.key];
          return copy;
        });
        showToast('Download failed. Please try again or pick another track.');
      }
    },
    [downloadProgressMap, openVideo, recordDownload, showToast]
  );

  const handleDownloadWav = useCallback(
    async (track: MusicTrack) => {
      const result = await downloadTrackAsWav(track);
      recordDownload(track, 'WAV', result.fileName, result.sizeBytes);
      showToast(`Converted and saved ${result.fileName}`);
    },
    [recordDownload, showToast]
  );

  const handleToggleSave = (track: MusicTrack) => {
    setSavedTracks((prev) => {
      const exists = prev.some((t) => t.key === track.key);
      if (exists) {
        showToast('Removed from Saved library');
        return prev.filter((t) => t.key !== track.key);
      }
      showToast('Saved to your library');
      return [track, ...prev];
    });
  };

  const handleShare = async (track: MusicTrack) => {
    const shareText = `${track.title} by ${track.artist}`;
    const shareUrl = track.externalUrl || window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: track.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // user canceled share dialog
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      showToast('Track link copied to clipboard');
    } catch {
      showToast('Share link ready: ' + shareUrl);
    }
  };

  const handleCopyLink = async (track: MusicTrack) => {
    const url = track.externalUrl || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied to clipboard');
    } catch {
      showToast('Could not copy link automatically');
    }
  };

  const handleFocusSearch = () => {
    setActiveTab('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => searchInputRef.current?.focus(), 120);
  };

  const handleTriggerInstall = async () => {
    const accepted = await triggerPwaInstall();
    if (accepted) {
      closeInfo();
      showToast('SoundDrop installed');
    }
  };

  const renderTrackGrid = (tracks: MusicTrack[], showRanks = false) => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {tracks.map((track, idx) => (
        <TrackCard
          key={track.key}
          track={track}
          rank={showRanks ? idx + 1 : undefined}
          isCurrent={currentAudio?.key === track.key}
          isPlaying={currentAudio?.key === track.key && isPlaying}
          isSaved={savedKeys.has(track.key)}
          downloadProgress={
            downloadProgressMap[track.key] !== undefined
              ? downloadProgressMap[track.key]
              : null
          }
          onPlay={handlePlay}
          onDownload={handleDownload}
          onOpenDetail={openDetail}
          onToggleSave={handleToggleSave}
          onShare={handleShare}
          onCopyLink={handleCopyLink}
        />
      ))}
    </div>
  );

  const renderSkeletonGrid = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Loading tracks">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-white dark:bg-[#142534] border border-slate-200 dark:border-[#23384a] p-4 space-y-4 animate-pulse"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-[74px] h-[74px] rounded-lg bg-slate-200 dark:bg-[#1f3447] shrink-0" />
            <div className="flex-1 space-y-2.5">
              <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-[#1f3447]" />
              <div className="h-3.5 w-1/2 rounded bg-slate-200 dark:bg-[#1f3447]" />
              <div className="h-3 w-2/5 rounded bg-slate-200 dark:bg-[#1f3447]" />
            </div>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-[#213547] flex gap-2.5">
            <div className="h-10 flex-1 rounded-xl bg-slate-200 dark:bg-[#1f3447]" />
            <div className="h-10 flex-1 rounded-xl bg-slate-200 dark:bg-[#1f3447]" />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col text-slate-900 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'charts' && chartTracks.length === 0) {
            fetchCharts(chartGenre, mediaFilter);
          }
        }}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onFocusSearch={handleFocusSearch}
        onOpenInstall={() => openInfo('install')}
        showInstallAction={!isInstalled}
        savedCount={savedTracks.length}
        downloadsCount={downloadHistory.length}
      />

      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 ${
          currentAudio ? 'pb-28' : 'pb-10'
        }`}
      >
        {/* Prominent Search Card (Tubidy-inspired hero anchor) */}
        {(activeTab === 'search' || activeTab === 'charts') && (
          <section className="max-w-3xl mx-auto">
            <div className="rounded-2xl bg-white/95 dark:bg-[#142534]/95 border border-slate-200 dark:border-[#24394b] p-4 sm:p-5 shadow-sm dark:shadow-none">
              <form onSubmit={handleSearchSubmit} className="space-y-3">
                <div className="relative flex items-center">
                  <Search
                    className="w-5 h-5 text-slate-400 dark:text-slate-400 absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Search songs, artists, albums, or mixtapes"
                    aria-label="Search music or videos"
                    className="w-full h-12 sm:h-[52px] pl-11 pr-10 rounded-xl bg-slate-50 dark:bg-[#233443] border border-slate-300 dark:border-[#34495c] text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:border-sky-500 focus:outline-none transition-colors"
                  />
                  {queryInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setQueryInput('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer"
                      aria-label="Clear search query"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="flex-1 min-h-[48px] px-6 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-75"
                  >
                    {isSearching ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Searching...</span>
                      </>
                    ) : (
                      <span>Search</span>
                    )}
                  </button>

                  {/* Interactive media format segmented control */}
                  <div
                    className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1c2f40] border border-slate-200 dark:border-[#2a4256] shrink-0"
                    role="tablist"
                    aria-label="Media format filter"
                  >
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'audio', label: 'MP3 / Audio' },
                        { id: 'video', label: 'MP4 Video' },
                      ] as { id: SearchMediaFilter; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={mediaFilter === opt.id}
                        onClick={() => handleFilterChange(opt.id)}
                        className={`flex-1 sm:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          mediaFilter === opt.id
                            ? 'bg-white dark:bg-sky-600 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>

              <p className="mt-3 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                MP3, M4A, WAV, and MP4 supported.
              </p>
            </div>

            {/* Charts button + Full length only toggle */}
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const nextTab = activeTab === 'charts' ? 'search' : 'charts';
                    setActiveTab(nextTab);
                    if (nextTab === 'charts' && chartTracks.length === 0) {
                      fetchCharts(chartGenre, mediaFilter);
                    }
                  }}
                  className={`min-h-[40px] px-5 rounded-full border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTab === 'charts'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white dark:bg-[#162838] border-slate-200 dark:border-[#2a4256] text-sky-700 dark:text-sky-300 hover:border-sky-400/60'
                  }`}
                >
                  <BarChart2 className="w-4 h-4" />
                  <span>Charts</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFullLengthOnly((prev) => !prev)}
                  aria-pressed={fullLengthOnly}
                  className={`min-h-[40px] px-4 rounded-full border text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    fullLengthOnly
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white dark:bg-[#162838] border-slate-200 dark:border-[#2a4256] text-slate-700 dark:text-slate-200 hover:border-sky-400/60'
                  }`}
                >
                  <span>Full length only</span>
                </button>
              </div>

              {activeTab === 'search' && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>{recentSearches.length > 0 ? 'Recent:' : 'Try:'}</span>
                  {(recentSearches.length > 0 ? recentSearches.slice(0, 4) : POPULAR_SEARCHES).map(
                    (term, idx, arr) => (
                      <span key={term} className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => runSearch(term, mediaFilter)}
                          className="hover:text-sky-600 dark:hover:text-sky-300 underline-offset-4 hover:underline transition-colors cursor-pointer"
                        >
                          {term}
                        </button>
                        {idx < arr.length - 1 && (
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                        )}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 1: Search Results (or Trending preview before first search) */}
        {activeTab === 'search' && (
          <section ref={resultsTopRef} className="mt-8 sm:mt-10 scroll-mt-20" aria-live="polite">
            {submittedQuery ? (
              <>
                <div className="mb-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5 text-balance">
                      <Search className="w-6 h-6 text-slate-400 dark:text-slate-300 shrink-0" aria-hidden="true" />
                      <span>{submittedQuery}</span>
                    </h1>
                    {!isSearching && !searchError && (
                      <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                        {visibleSearchTracks.length} {visibleSearchTracks.length === 1 ? 'result' : 'results'}
                      </span>
                    )}
                  </div>
                  {!isSearching && !searchError && searchBroadened && visibleSearchTracks.length > 0 && (
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      No exact match found for every word — showing closest related African &amp; global tracks.
                    </p>
                  )}
                </div>

                {isSearching ? (
                  renderSkeletonGrid()
                ) : searchError ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-8 text-center">
                    <p className="text-sm text-rose-600 dark:text-rose-400">{searchError}</p>
                    <button
                      type="button"
                      onClick={() => runSearch(submittedQuery, mediaFilter)}
                      className="mt-4 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                ) : visibleSearchTracks.length === 0 ? (
                  <div className="space-y-6">
                    <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-10 text-center">
                      <Music2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                      <p className="text-base font-medium text-slate-800 dark:text-slate-100">
                        {fullLengthOnly && searchTracks.length > 0
                          ? 'No full-length matches on this page'
                          : 'No matching tracks found'}
                      </p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {fullLengthOnly && searchTracks.length > 0
                          ? `Found ${searchTracks.length} 30-second previews from Deezer or Apple Music.`
                          : 'Try another artist name, song title, or switch the filter to All.'}
                      </p>
                      {fullLengthOnly && searchTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFullLengthOnly(false)}
                          className="mt-4 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                        >
                          Show all results
                        </button>
                      )}
                    </div>
                    {(searchPage > 1 || searchHasMore) && (
                      <nav
                        aria-label="Search results pagination"
                        className="pt-2 flex items-center justify-between gap-4"
                      >
                        <button
                          type="button"
                          disabled={searchPage <= 1 || isSearching}
                          onClick={() => {
                            runSearch(submittedQuery, mediaFilter, searchPage - 1);
                            resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[42px] px-5 rounded-xl border border-slate-200 dark:border-[#24394b] bg-white dark:bg-[#0f1f2b] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400/70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-slate-200 dark:disabled:hover:border-[#24394b] transition-colors cursor-pointer"
                        >
                          Previous
                        </button>
                        <span className="text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          Page {searchPage}
                        </span>
                        <button
                          type="button"
                          disabled={!searchHasMore || isSearching}
                          onClick={() => {
                            runSearch(submittedQuery, mediaFilter, searchPage + 1);
                            resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[42px] px-5 rounded-xl border border-slate-200 dark:border-[#24394b] bg-white dark:bg-[#0f1f2b] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400/70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-slate-200 dark:disabled:hover:border-[#24394b] transition-colors cursor-pointer"
                        >
                          Next
                        </button>
                      </nav>
                    )}
                  </div>
                ) : (
                  <>
                    {renderTrackGrid(visibleSearchTracks)}
                    {(searchPage > 1 || searchHasMore) && (
                      <nav
                        aria-label="Search results pagination"
                        className="mt-8 pt-2 flex items-center justify-between gap-4"
                      >
                        <button
                          type="button"
                          disabled={searchPage <= 1 || isSearching}
                          onClick={() => {
                            runSearch(submittedQuery, mediaFilter, searchPage - 1);
                            resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[42px] px-5 rounded-xl border border-slate-200 dark:border-[#24394b] bg-white dark:bg-[#0f1f2b] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400/70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-slate-200 dark:disabled:hover:border-[#24394b] transition-colors cursor-pointer"
                        >
                          Previous
                        </button>

                        <span className="text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          Page {searchPage}
                        </span>

                        <button
                          type="button"
                          disabled={!searchHasMore || isSearching}
                          onClick={() => {
                            runSearch(submittedQuery, mediaFilter, searchPage + 1);
                            resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="min-h-[42px] px-5 rounded-xl border border-slate-200 dark:border-[#24394b] bg-white dark:bg-[#0f1f2b] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400/70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-slate-200 dark:disabled:hover:border-[#24394b] transition-colors cursor-pointer"
                        >
                          Next
                        </button>
                      </nav>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-balance">
                    Trending Now
                  </h1>
                  <button
                    type="button"
                    onClick={() => setActiveTab('charts')}
                    className="text-sm font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Browse all genres
                  </button>
                </div>

                {isLoadingCharts ? (
                  renderSkeletonGrid()
                ) : chartsError ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-8 text-center">
                    <p className="text-sm text-slate-600 dark:text-slate-300">{chartsError}</p>
                    <button
                      type="button"
                      onClick={() => fetchCharts('All', mediaFilter)}
                      className="mt-4 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                    >
                      Reload charts
                    </button>
                  </div>
                ) : (
                  renderTrackGrid(visibleChartTracks, true)
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 2: Top Charts */}
        {activeTab === 'charts' && (
          <section className="mt-8 sm:mt-10" aria-live="polite">
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Top Charts
              </h1>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {CHART_GENRES.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => handleGenreChange(genre)}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      chartGenre === genre
                        ? 'bg-sky-600 text-white'
                        : 'bg-white dark:bg-[#142534] border border-slate-200 dark:border-[#23384a] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>
            </div>

            {isLoadingCharts ? (
              renderSkeletonGrid()
            ) : chartsError ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-8 text-center">
                <p className="text-sm text-rose-600 dark:text-rose-400">{chartsError}</p>
                <button
                  type="button"
                  onClick={() => fetchCharts(chartGenre, mediaFilter)}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : visibleChartTracks.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-10 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No chart entries available for this filter.
                </p>
              </div>
            ) : (
              renderTrackGrid(visibleChartTracks, true)
            )}
          </section>
        )}

        {/* TAB 3: Saved Library */}
        {activeTab === 'saved' && (
          <section className="mt-2">
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Saved Library
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Bookmarked tracks stored locally on this device.
                </p>
              </div>
              {savedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedTracks([]);
                    showToast('Saved library cleared');
                  }}
                  className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear all</span>
                </button>
              )}
            </div>

            {savedTracks.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-12 text-center">
                <Bookmark className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <p className="text-base font-medium text-slate-800 dark:text-slate-100">
                  No saved tracks yet
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Use the menu on any song to bookmark it for quick playback and downloads.
                </p>
                <button
                  type="button"
                  onClick={handleFocusSearch}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Search music
                </button>
              </div>
            ) : (
              renderTrackGrid(savedTracks)
            )}
          </section>
        )}

        {/* TAB 4: Downloads History */}
        {activeTab === 'downloads' && (
          <section className="mt-2">
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  Downloads
                </h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Recent files saved from SoundDrop.
                </p>
              </div>
              {downloadHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDownloadHistory([]);
                    showToast('Download history cleared');
                  }}
                  className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear history</span>
                </button>
              )}
            </div>

            {downloadHistory.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] p-12 text-center">
                <Download className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <p className="text-base font-medium text-slate-800 dark:text-slate-100">
                  No downloads yet
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Click Download on any audio or video track and it will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('charts')}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Explore charts
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#23384a] rounded-2xl border border-slate-200 dark:border-[#23384a] bg-white dark:bg-[#142534] overflow-hidden">
                {downloadHistory.map((item) => (
                  <div
                    key={item.key}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#192c3e] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.fileName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {[
                          item.format,
                          formatBytes(item.sizeBytes),
                          new Date(item.downloadedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          }),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePlay(item.track)}
                        className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-[#1f3548] text-slate-700 dark:text-sky-200 hover:bg-slate-200 dark:hover:bg-[#274259] cursor-pointer"
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(item.track)}
                        className="px-3 py-2 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
                      >
                        Download again
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Install SoundDrop button above footer (hidden when already installed in standalone mode) */}
        {!isInstalled && (
          <div className="mt-14 flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  handleTriggerInstall();
                } else {
                  openInfo('install');
                }
              }}
              className="min-h-[44px] px-6 rounded-full bg-white dark:bg-[#152838] border border-slate-200 dark:border-[#2a4256] hover:border-sky-400/60 text-sky-700 dark:text-sky-300 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isIOS ? 'Install on iPhone' : 'Install SoundDrop'}</span>
            </button>
          </div>
        )}
      </main>

      {/* Clean Footer matching screenshot links */}
      <footer
        className={`border-t border-slate-200/80 dark:border-[#1c3042] bg-white/70 dark:bg-[#0d1c28]/80 ${
          currentAudio ? 'pb-24' : 'pb-6'
        }`}
      >
        <div className="max-w-4xl mx-auto px-4 pt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-sm font-medium">
          {FOOTER_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => openInfo(link.id)}
              className="text-sky-600 dark:text-sky-400 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {link.label}
            </button>
          ))}
        </div>
        <p className="mt-5 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          © 2026 SoundDrop
        </p>
      </footer>

      {/* Persistent Audio Player Bar */}
      {currentAudio && (
        <AudioPlayerBar
          track={currentAudio}
          isPlaying={isPlaying}
          onPlayStateChange={setIsPlaying}
          onProgressChange={setAudioProgress}
          seekTarget={seekTarget}
          repeatMode={repeatMode}
          onPrev={handlePrevTrack}
          onNext={handleNextTrack}
          hasPrev={hasPrev}
          hasNext={hasNext}
          onDownload={handleDownload}
          onOpenNowPlaying={openNowPlaying}
          onClose={() => {
            setIsPlaying(false);
            if (isNowPlayingOpen) closeNowPlaying();
            setCurrentAudio(null);
            setPlaybackQueue([]);
          }}
          onError={(msg) => showToast(msg)}
          playRequestKey={playRequestKey}
        />
      )}

      {/* Full-Screen Unique Now Playing View */}
      {isNowPlayingOpen && currentAudio && (
        <NowPlayingModal
          track={currentAudio}
          isPlaying={isPlaying}
          isBuffering={audioProgress.isBuffering}
          currentTime={audioProgress.currentTime}
          duration={audioProgress.duration}
          isSaved={savedKeys.has(currentAudio.key)}
          hasPrev={hasPrev}
          hasNext={hasNext}
          shuffleEnabled={shuffleEnabled}
          repeatMode={repeatMode}
          downloadProgress={
            downloadProgressMap[currentAudio.key] !== undefined
              ? downloadProgressMap[currentAudio.key]
              : null
          }
          onTogglePlay={() => setIsPlaying((prev) => !prev)}
          onSeek={handleSeek}
          onPrev={handlePrevTrack}
          onNext={handleNextTrack}
          onToggleShuffle={() => setShuffleEnabled((prev) => !prev)}
          onCycleRepeat={handleCycleRepeat}
          onToggleSave={handleToggleSave}
          onDownload={handleDownload}
          onOpenFormats={openDetail}
          onShare={handleShare}
          onClose={closeNowPlaying}
        />
      )}

      {/* Video Player Modal (MP4) */}
      {activeVideo && (
        <VideoPlayerModal
          track={activeVideo}
          onDownload={handleDownload}
          onClose={closeVideo}
        />
      )}

      {/* Track Detail & Format Picker Sheet */}
      {detailTrack && (
        <TrackDetailModal
          track={detailTrack}
          isCurrent={currentAudio?.key === detailTrack.key}
          isPlaying={currentAudio?.key === detailTrack.key && isPlaying}
          isSaved={savedKeys.has(detailTrack.key)}
          downloadProgress={
            downloadProgressMap[detailTrack.key] !== undefined
              ? downloadProgressMap[detailTrack.key]
              : null
          }
          onPlay={handlePlay}
          onDownloadOriginal={handleDownload}
          onDownloadWav={handleDownloadWav}
          onToggleSave={handleToggleSave}
          onShare={handleShare}
          onClose={closeDetail}
        />
      )}

      {/* Footer Info & Install Modals */}
      {infoPage && (
        <InfoModal
          page={infoPage}
          canPromptInstall={isInstallable}
          onTriggerInstall={handleTriggerInstall}
          onClose={closeInfo}
        />
      )}

      {/* Offline Connectivity Banner */}
      <OfflineIndicator hasBottomPlayer={Boolean(currentAudio)} />

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-sm font-medium shadow-lg max-w-[90vw] truncate ${
            currentAudio ? 'bottom-24' : 'bottom-6'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
