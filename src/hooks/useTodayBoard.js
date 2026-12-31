import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import {
  enqueueWrite, getQueueSnapshot, isOnline, removeFromQueue, subscribeQueue,
} from '@/lib/offlineQueue';
import { looksLikeNetworkError } from '@/lib/offlineExecutors';
import { useDayAttendance } from '@/hooks/useDayAttendance';

/** מסך "היום": נוכחות (useDayAttendance) ונקודות של יום אחד, עם תור מקומי בניתוק. */
export function useTodayBoard(date) {
  const qc = useQueryClient();
  const attendance = useDayAttendance(date);
  const rewardsKey = useMemo(() => ['rewards', 'day', date], [date]);
  const rewards = useQuery({
    queryKey: rewardsKey,
    queryFn: () => base44.entities.Reward.filter({ date }, '-created_date', 500),
  });

  const [localPoints, setLocalPoints] = useState([]);
  const [queue, setQueue] = useState(getQueueSnapshot);
  const undone = useRef(new Set());

  // נקודה שיצאה מהתור (סונכרנה) נשארת על המסך עד לקריאה חוזרת מהשרת.
  const previousQueue = useRef(queue);
  useEffect(() => subscribeQueue((items) => {
    const left = new Set(items.map((e) => e.id));
    const synced = previousQueue.current.filter((e) => (
      e.kind === 'reward' && e.payload.date === date && !left.has(e.id) && !undone.current.has(e.id)
    ));
    previousQueue.current = items;
    setQueue(items);
    if (synced.length) {
      qc.setQueryData(rewardsKey, (old = []) => [...synced.map((e) => ({ id: e.id, ...e.payload })), ...old]);
      qc.invalidateQueries({ queryKey: rewardsKey });
    }
  }), [qc, date, rewardsKey]);

  const points = useMemo(() => {
    const map = {};
    const add = (r) => { map[r.student_id] = (map[r.student_id] || 0) + (Number(r.points) || 0); };
    (rewards.data || []).forEach(add);
    localPoints.filter((r) => r.date === date).forEach(add);
    queue.filter((e) => e.kind === 'reward' && e.payload.date === date).forEach((e) => add(e.payload));
    return map;
  }, [rewards.data, localPoints, queue, date]);

  const addPoints = useCallback(async (student, amount, reason) => {
    const payload = { student_id: student.id, student_name: student.name, points: amount, reason, date };
    const label = `${amount > 0 ? `+${amount}` : `−${Math.abs(amount)}`} ל${student.name} · ${reason}`;

    const queueIt = () => {
      const entryId = enqueueWrite('reward', payload);
      toast.success(label, {
        description: 'יישלח כשהחיבור יחזור',
        action: {
          label: 'ביטול',
          onClick: () => {
            if (!getQueueSnapshot().some((e) => e.id === entryId)) {
              toast.error('הנקודה כבר נשלחה');
              return;
            }
            undone.current.add(entryId);
            removeFromQueue(entryId);
          },
        },
      });
    };
    if (!isOnline()) { queueIt(); return; }

    const pending = { ...payload, id: `local-${Date.now()}-${Math.random()}` };
    setLocalPoints((old) => [...old, pending]);
    const dropPending = () => setLocalPoints((old) => old.filter((r) => r.id !== pending.id));
    try {
      const saved = await base44.entities.Reward.create(payload);
      await qc.cancelQueries({ queryKey: rewardsKey });
      qc.setQueryData(rewardsKey, (old = []) => [{ ...payload, ...saved }, ...old]);
      dropPending();
      toast.success(label, {
        action: {
          label: 'ביטול',
          onClick: async () => {
            try {
              await base44.entities.Reward.delete(saved.id);
              await qc.cancelQueries({ queryKey: rewardsKey });
              qc.setQueryData(rewardsKey, (old = []) => old.filter((r) => r.id !== saved.id));
            } catch {
              toast.error('הביטול לא הצליח. נסו שוב');
            }
          },
        },
      });
    } catch (err) {
      dropPending();
      if (looksLikeNetworkError(err)) queueIt();
      else toast.error('הנקודה לא נשמרה. נסו שוב');
    }
  }, [date, qc, rewardsKey]);

  return { attendance, points, addPoints };
}
