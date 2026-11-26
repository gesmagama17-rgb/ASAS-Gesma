import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  OFFLINE_STORAGE_CHANGED_EVENT,
  offlineExamStore,
} from '../utils/offlineExamStorage';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [recentSyncedCount, setRecentSyncedCount] = useState(0);
  const clearToastTimerRef = useRef<number | null>(null);

  const refreshPendingCount = useCallback(async () => {
    const pending = await offlineExamStore.getPendingSubmissions();
    setPendingCount(pending.length);
    return pending.length;
  }, []);

  const triggerSync = useCallback(
    async (includePermanentErrors = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const pending = await offlineExamStore.getPendingSubmissions();
      if (pending.length === 0) {
        setPendingCount(0);
        return;
      }
      setIsSyncing(true);
      try {
        const summary = await offlineExamStore.syncPendingSubmissions({
          includePermanentErrors,
        });
        setPendingCount(summary.remainingCount);
        if (summary.synced.length > 0) {
          setRecentSyncedCount((prev) => prev + summary.synced.length);
          if (clearToastTimerRef.current !== null) {
            window.clearTimeout(clearToastTimerRef.current);
          }
          clearToastTimerRef.current = window.setTimeout(() => {
            setRecentSyncedCount(0);
          }, 5000);
        }
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  useEffect(() => {
    void refreshPendingCount();

    const handleStorageChange = () => {
      void refreshPendingCount();
    };
    window.addEventListener(OFFLINE_STORAGE_CHANGED_EVENT, handleStorageChange);
    return () => {
      window.removeEventListener(OFFLINE_STORAGE_CHANGED_EVENT, handleStorageChange);
      if (clearToastTimerRef.current !== null) {
        window.clearTimeout(clearToastTimerRef.current);
      }
    };
  }, [refreshPendingCount]);

  useEffect(() => {
    if (!isOnline) return;
    void triggerSync(false);
    const interval = window.setInterval(() => {
      void triggerSync(false);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [isOnline, triggerSync]);

  if (!isOnline) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white shadow-md"
      >
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>
          Mode Offline — Jawaban tersimpan aman di perangkat
          {pendingCount > 0 ? ` · ${pendingCount} menunggu kirim` : ''}
        </span>
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-lg bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white shadow-md tabular-nums"
      >
        <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
        <span>
          {isSyncing
            ? `Mengirim ${pendingCount} jawaban tersimpan...`
            : `${pendingCount} jawaban tersimpan siap dikirim`}
        </span>
        {!isSyncing && (
          <button
            type="button"
            onClick={() => void triggerSync(true)}
            className="ml-1 px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
          >
            Kirim
          </button>
        )}
      </div>
    );
  }

  if (recentSyncedCount > 0) {
    return (
      <div
        role="status"
        className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-md tabular-nums"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{recentSyncedCount} jawaban tersimpan berhasil dikirim ke server.</span>
      </div>
    );
  }

  return null;
};
