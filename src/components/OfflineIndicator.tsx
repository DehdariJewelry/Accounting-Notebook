import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="fixed top-3 inset-x-3 z-50 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl border border-amber-700/30 bg-amber-500 px-3.5 py-2 text-xs font-bold text-[#1b212a] shadow-lg sm:inset-x-auto sm:top-auto sm:bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:right-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>حالت آفلاین — اطلاعات به صورت محلی ذخیره می‌شود</span>
    </div>
  );
};
