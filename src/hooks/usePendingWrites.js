import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getQueueSnapshot, removeFromQueue, subscribeQueue } from '@/lib/offlineQueue';

/**
 * הפעולות מסוג אחד שממתינות בתור המקומי, להצגה על המסך יחד עם נתוני השרת.
 * פעולה שנשלחה נשארת ברשימה עד שהנתונים נטענים מחדש, כדי שלא תיעלם לרגע.
 */
export function usePendingWrites(kind, listKey) {
  const qc = useQueryClient();
  const [entries, setEntries] = useState(() => getQueueSnapshot().filter((e) => e.kind === kind));
  const known = useRef(entries);
  const discarded = useRef(new Set());

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeQueue((items) => {
      const mine = items.filter((e) => e.kind === kind);
      const ids = new Set(mine.map((e) => e.id));
      const sent = known.current.filter((e) => !ids.has(e.id) && !discarded.current.has(e.id));
      known.current = mine;
      setEntries((old) => [
        ...old.filter((e) => !ids.has(e.id) && !discarded.current.has(e.id)), ...mine,
      ]);
      if (sent.length) {
        const sentIds = new Set(sent.map((e) => e.id));
        qc.invalidateQueries({ queryKey: [listKey] }).finally(() => {
          if (active) setEntries((old) => old.filter((e) => !sentIds.has(e.id)));
        });
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [qc, kind, listKey]);

  /** ביטול פעולה שעוד לא נשלחה. */
  const discard = useCallback((id) => {
    discarded.current.add(id);
    removeFromQueue(id);
  }, []);

  return { entries, discard };
}
