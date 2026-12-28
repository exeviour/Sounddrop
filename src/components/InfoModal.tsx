import { useEffect } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import type { InfoModalPage } from '../types.ts';

interface InfoModalProps {
  page: InfoModalPage;
  canPromptInstall: boolean;
  onTriggerInstall: () => void;
  onClose: () => void;
}

const INFO_CONTENT: Record<Exclude<InfoModalPage, 'install'>, { title: string; body: string[] }> = {
  about: {
    title: 'About SoundDrop',
    body: [
      'SoundDrop is a fast, lightweight music and video search web app built for mobile phones and desktop browsers. Search artists, songs, mixes, and music videos with one-tap streaming and direct downloads.',
      'Audio and video results are fetched live from public music catalogs including Audius (independent full-length MP3 tracks) and Apple iTunes (song and MP4 music video previews).',
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    body: [
      'What formats are supported? SoundDrop supports MP3 and M4A audio plus MP4 music videos. Inside any track detail sheet, you can also convert audio tracks to uncompressed 16-bit WAV directly in your browser.',
      'Why are some tracks full length and others 30-second previews? Independent releases from Audius stream and download in full. Tracks sourced from the iTunes catalog provide official 30-second audio and MP4 music video previews.',
      'Where are my saved songs and download history stored? Saved tracks, theme choice, and download history stay privately on your device inside browser storage with no account required.',
    ],
  },
  dmca: {
    title: 'DMCA & Copyright Policy',
    body: [
      'SoundDrop does not host copyrighted audio or video files on its servers. All metadata and media streams are indexed and relayed in real time from official public APIs (Audius and Apple iTunes).',
      'Rights holders seeking removal of any track should submit a notice directly to the originating platform where the media is hosted.',
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    body: [
      'SoundDrop acts strictly as a search and playback interface for publicly accessible music catalogs. Availability, audio duration, and download permissions are controlled by the originating media providers.',
      'Please respect artists and local copyright laws when downloading or sharing media.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      'SoundDrop does not require account registration, does not track personal profiles, and does not sell visitor data.',
      'Your theme preference, saved tracks, recent searches, and download history remain locally inside your browser storage and can be cleared anytime.',
    ],
  },
  terms: {
    title: 'Terms of Use',
    body: [
      'By using SoundDrop, you agree to use search, streaming, and download features strictly for personal, lawful listening.',
      'Automated scraping, abusive request rates, or redistribution of third-party content without permission is not permitted.',
    ],
  },
  contact: {
    title: 'Contact',
    body: [
      'Questions about SoundDrop or a playback issue on your device? Check that your browser permits downloads and that audio playback is not blocked by battery-saver mode.',
      'For general inquiries, reach out via support@sounddrop.app.',
    ],
  },
};

export function InfoModal({ page, canPromptInstall, onTriggerInstall, onClose }: InfoModalProps) {
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (page === 'install') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Install SoundDrop"
      >
        <div
          className="w-full max-w-md rounded-2xl bg-white dark:bg-[#132433] border border-slate-200 dark:border-[#24394b] shadow-2xl p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                Install SoundDrop
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1d3346] cursor-pointer"
              aria-label="Close install dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Add SoundDrop to your home screen for faster one-tap music search, charts, and downloads.
          </p>

          {canPromptInstall ? (
            <button
              type="button"
              onClick={onTriggerInstall}
              className="mt-5 w-full min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Install now</span>
            </button>
          ) : (
            <div className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-[#223749] pt-4">
              <p>
                <strong className="text-slate-900 dark:text-slate-100">Android Chrome:</strong> Tap the browser menu (three dots) and choose <span className="font-medium">Add to Home screen</span>.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-slate-100">iPhone / iPad Safari:</strong> Tap the Share button and choose <span className="font-medium">Add to Home Screen</span>.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-slate-100">Desktop Chrome / Edge:</strong> Click the install icon in the address bar.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const content = INFO_CONTENT[page];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={content.title}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#132433] border border-slate-200 dark:border-[#24394b] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-[#223749]">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {content.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1d3346] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {content.body.map((paragraph, idx) => (
            <p key={idx}>{paragraph}</p>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1e3345] hover:bg-slate-200 dark:hover:bg-[#264158] text-slate-800 dark:text-slate-100 text-sm font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
