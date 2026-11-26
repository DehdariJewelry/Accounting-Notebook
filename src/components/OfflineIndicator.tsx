import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      dir="rtl"
      className="fixed bottom-20 right-3 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg sm:bottom-4 sm:right-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>حالت آفلاین — اطلاعات به صورت محلی ذخیره می‌شود</span>
    </div>
  );
};
