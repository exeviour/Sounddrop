import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';

interface OfflineIndicatorProps {
  hasBottomPlayer: boolean;
}

export function OfflineIndicator({ hasBottomPlayer }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg ${
        hasBottomPlayer ? 'bottom-24' : 'bottom-4'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline mode — showing cached music data</span>
    </div>
  );
}
