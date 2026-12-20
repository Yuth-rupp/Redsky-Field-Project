import React from 'react';
import { WifiOff } from 'lucide-react';
import { useFarmState } from '../hooks/useFarmState';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { pendingOfflineCount } = useFarmState();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        Offline Mode — IndexedDB active
        {pendingOfflineCount > 0 ? ` (${pendingOfflineCount} saved locally)` : ''}
      </span>
    </div>
  );
};
