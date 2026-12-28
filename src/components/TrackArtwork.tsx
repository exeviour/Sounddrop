import { useState } from 'react';
import { Film, Music2 } from 'lucide-react';
import type { MediaKind } from '../types.ts';

interface TrackArtworkProps {
  src: string;
  fallbackSrc?: string;
  alt: string;
  mediaKind: MediaKind;
  className?: string;
  iconClassName?: string;
}

export function TrackArtwork({
  src,
  fallbackSrc,
  alt,
  mediaKind,
  className = 'w-20 h-20 rounded-xl',
  iconClassName = 'w-7 h-7',
}: TrackArtworkProps) {
  const [attempt, setAttempt] = useState<0 | 1 | 2>(src ? 0 : fallbackSrc ? 1 : 2);
  const currentSrc = attempt === 0 ? src : attempt === 1 ? fallbackSrc || '' : '';

  if (attempt === 2 || !currentSrc) {
    return (
      <div
        className={`${className} shrink-0 flex items-center justify-center bg-gradient-to-br from-sky-900/70 via-slate-800 to-slate-900 text-sky-300/90 border border-slate-300/40 dark:border-[#2a4358]`}
        aria-label={alt}
      >
        {mediaKind === 'video' ? (
          <Film className={iconClassName} />
        ) : (
          <Music2 className={iconClassName} />
        )}
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (attempt === 0 && fallbackSrc && fallbackSrc !== src) {
          setAttempt(1);
        } else {
          setAttempt(2);
        }
      }}
      className={`${className} shrink-0 object-cover bg-slate-200 dark:bg-slate-800`}
    />
  );
}
