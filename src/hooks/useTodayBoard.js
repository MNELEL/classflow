import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import {
  enqueueWrite, flushQueue, getQueueSnapshot, isOnline, removeFromQueue, subscribeQueue,
} from '@/lib/offlineQueue';
import { OFFLINE_EXECUTORS, looksLikeNetworkError } from '@/lib/offlineExecutors';

const isQueuedAttendance = (e, date, studentId) =>
  e.kind === 'attendance' && e.payload.date === date && (!studentId || e.payload.studentId === studentId);

/**
 * נוכחות ונקודות של יום אחד: מציג כל הקשה מיד, שולח בסדר הנכון לכל תלמיד,
 * ובניתוק מעביר לתור המקומי. הכתיבות לא עוברות דרך useMutation, כי react-query
 * משהה מוטציות כשאין רשת והן לא היו מגיעות לתור ששורד סגירה של האפליקציה.
 */
export function useTodayBoard(date) {
  const qc = useQueryClient();
  const attendanceKey = useMemo(() => ['attendance', 'day', date], [date]);
  const rewardsKey = useMemo(() => ['rewards', 'day', date], [date]);

  const attendance = useQuery({
    queryKey: attendanceKey,
    queryFn: () => base44.entities.Attendance.filter({ date }, '-updated_date', 500),
  });
  const rewards = useQuery({
    queryKey: rewardsKey,
    queryFn: () => base44.entities.Reward.filter({ date }, '-created_date', 500),
  });

  // הקשות שטרם אושרו מהשרת: `${date}|${studentId}` -> status
  const [local, setLocal] = useState({});
  const [localPoints, setLocalPoints] = useState([]);
  const [queue, setQueue] = useState(getQueueSnapshot);
  const wanted = useRef(new Map());
  const busy = useRef(new Set());
  const undone = useRef(new Set());

  const putRecords = useCallback((records) => {
    const ids = new Set(records.map((r) => r.student_id));
    qc.setQueryData(attendanceKey, (old = []) => [...old.filter((a) => !ids.has(a.student_id)), ...records]);
  }, [qc, attendanceKey]);

  // כשפעולה יוצאת מהתור (סונכרנה) משאירים אותה על המסך עד לקריאה חוזרת מהשרת.
  const previousQueue = useRef(queue);
  useEffect(() => subscribeQueue((items) => {
    const left = new Set(items.map((e) => e.id));
    const gone = previousQueue.current.filter((e) => !left.has(e.id) && !undone.current.has(e.id));
    previousQueue.current = items;
    setQueue(items);
    const marks = gone.filter((e) => isQueuedAttendance(e, date));
    const points = gone.filter((e) => e.kind === 'reward' && e.payload.date === date);
    if (marks.length) {
      putRecords(marks.map((e) => ({ id: e.id, student_id: e.payload.studentId, date, status: e.payload.status })));
      qc.invalidateQueries({ queryKey: attendanceKey });
    }
    if (points.length) {
      qc.setQueryData(rewardsKey, (old = []) => [...points.map((e) => ({ id: e.id, ...e.payload })), ...old]);
      qc.invalidateQueries({ queryKey: rewardsKey });
    }
  }), [qc, date, attendanceKey, rewardsKey, putRecords]);

  const statuses = useMemo(() => {
    const map = {};
    // הרשימה ממוינת מהחדש לישן; אם יש כפילות ישנה, החדשה קובעת.
    (attendance.data || []).forEach((a) => { if (!map[a.student_id]) map[a.student_id] = a.status; });
    queue.forEach((e) => { if (isQueuedAttendance(e, date)) map[e.payload.studentId] = e.payload.status; });
    Object.entries(local).forEach(([key, status]) => {
      const [day, id] = key.split('|');
      if (day === date) map[id] = status;
    });
    return map;
  }, [attendance.data, queue, local, date]);

  const points = useMemo(() => {
    const map = {};
    const add = (r) => { map[r.student_id] = (map[r.student_id] || 0) + (Number(r.points) || 0); };
    (rewards.data || []).forEach(add);
    localPoints.filter((r) => r.date === date).forEach(add);
    queue.filter((e) => e.kind === 'reward' && e.payload.date === date).forEach((e) => add(e.payload));
    return map;
  }, [rewards.data, localPoints, queue, date]);

  const clearLocal = useCallback((keys) => setLocal((old) => {
    const next = { ...old };
    keys.forEach((k) => delete next[k]);
    return next;
  }), []);

  // שולח לתלמיד אחד, בקשה אחרי בקשה, תמיד את הסטטוס האחרון שנבחר.
  const pump = useCallback(async (studentId) => {
    const key = `${date}|${studentId}`;
    if (busy.current.has(key)) return;
    busy.current.add(key);
    try {
      while (wanted.current.has(key)) {
        const status = wanted.current.get(key);
        wanted.current.delete(key);
        const payload = { studentId, date, status };
        // אם כבר יש סימון ממתין לתלמיד — גם החדש נכנס לתור, כדי שהישן לא ידרוס אותו.
        if (!isOnline() || getQueueSnapshot().some((e) => isQueuedAttendance(e, date, studentId))) {
          enqueueWrite('attendance', payload);
          if (isOnline()) flushQueue(OFFLINE_EXECUTORS);
          continue;
        }
        try {
          const saved = await OFFLINE_EXECUTORS.attendance(payload);
          await qc.cancelQueries({ queryKey: attendanceKey });
          putRecords([{ ...saved, student_id: studentId, date, status }]);
        } catch (err) {
          if (looksLikeNetworkError(err)) {
            enqueueWrite('attendance', payload);
          } else if (!wanted.current.has(key)) {
            toast.error('הנוכחות לא נשמרה. נסו שוב');
            qc.invalidateQueries({ queryKey: attendanceKey });
          }
        }
      }
    } finally {
      busy.current.delete(key);
      clearLocal([key]);
    }
  }, [date, qc, attendanceKey, putRecords, clearLocal]);

  const setStatus = useCallback((studentId, status) => {
    const key = `${date}|${studentId}`;
    wanted.current.set(key, status);
    setLocal((old) => ({ ...old, [key]: status }));
    pump(studentId);
  }, [date, pump]);

  /** מסמן "נוכח" לכל מי שטרם סומן, בלי לגעת במי שכבר סומן — גם אם סומן ממכשיר אחר. */
  const markRestPresent = useCallback(async (studentIds) => {
    const ids = studentIds.filter((id) => !statuses[id] && !busy.current.has(`${date}|${id}`));
    if (!ids.length) return;
    const keys = ids.map((id) => `${date}|${id}`);
    keys.forEach((k) => busy.current.add(k));
    setLocal((old) => ({ ...old, ...Object.fromEntries(keys.map((k) => [k, 'present'])) }));
    const queueAll = () => ids.forEach((id) => enqueueWrite('attendance', { studentId: id, date, status: 'present' }));
    try {
      if (!isOnline()) {
        queueAll();
      } else {
        const existing = await base44.entities.Attendance.filter({ date }, '-updated_date', 500);
        const marked = new Set(existing.map((a) => a.student_id));
        const missing = ids.filter((id) => !marked.has(id)).map((id) => ({ student_id: id, date, status: 'present' }));
        if (missing.length) await base44.entities.Attendance.bulkCreate(missing);
        await qc.cancelQueries({ queryKey: attendanceKey });
        putRecords([...existing, ...missing.map((r) => ({ ...r, id: `new-${r.student_id}` }))]);
      }
    } catch (err) {
      if (looksLikeNetworkError(err)) queueAll();
      else {
        toast.error('הנוכחות לא נשמרה. נסו שוב');
        qc.invalidateQueries({ queryKey: attendanceKey });
      }
    } finally {
      keys.forEach((k) => busy.current.delete(k));
      clearLocal(keys.filter((k) => !wanted.current.has(k)));
      ids.forEach((id) => { if (wanted.current.has(`${date}|${id}`)) pump(id); });
    }
  }, [statuses, date, qc, attendanceKey, putRecords, clearLocal, pump]);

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

  return {
    statuses, points, setStatus, markRestPresent, addPoints,
    isLoading: attendance.isLoading,
    isError: attendance.isError && !attendance.data,
    refetch: attendance.refetch,
  };
}
