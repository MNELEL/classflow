import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { OFFLINE_EXECUTORS } from '@/lib/offlineExecutors';
import {
  subscribeQueue, flushQueue, isOnline,
} from '@/lib/offlineQueue';

/**
 * Hook משותף לתור הסנכרון: חושף את אורך התור הנוכחי, ומריץ flush אוטומטי
 * ברגע שהחיבור חוזר (אירוע 'online') וגם בטעינה הראשונית של האפליקציה,
 * למקרה שהיו פעולות ממתינות מסשן קודם.
 */
export function useOfflineSyncQueue() {
  const [queue, setQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const runFlush = useCallback(async () => {
    if (!isOnline() || syncing) return;
    setSyncing(true);
    try {
      const { sent } = await flushQueue(OFFLINE_EXECUTORS);
      if (sent > 0) {
        toast.success(sent === 1 ? 'פעולה אחת סונכרנה' : `${sent} פעולות סונכרנו`);
      }
    } finally {
      setSyncing(false);
    }
  }, [syncing]);

  useEffect(() => subscribeQueue(setQueue), []);

  useEffect(() => {
    runFlush();
    window.addEventListener('online', runFlush);
    return () => window.removeEventListener('online', runFlush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { pendingCount: queue.length, syncing, runFlush };
}
