import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import {
  enqueueWrite, flushQueue, getQueueSnapshot, isOnline, subscribeQueue,
} from '@/lib/offlineQueue';
import { OFFLINE_EXECUTORS, looksLikeNetworkError } from '@/lib/offlineExecutors';

const isQueued = (e, date, studentId) =>
  e.kind === 'attendance' && e.payload.date === date && (!studentId || e.payload.studentId === studentId);

/** רק השדות שהוגדרו בפועל, כדי שסימון סטטוס לא ימחק הצדקה קיימת. */
function markFields({ status, justified, justification_reason }) {
  const fields = { status };
  if (justified !== undefined) fields.justified = justified;
  if (justification_reason !== undefined) fields.justification_reason = justification_reason;
  return fields;
}

/**
 * נוכחות של יום אחד, משותף למסך "היום" ולמסך הנוכחות: מציג כל סימון מיד, שולח
 * בסדר הנכון לכל תלמיד, ובניתוק מעביר לתור המקומי. הכתיבות לא עוברות דרך
 * useMutation, כי react-query משהה מוטציות כשאין רשת והן לא היו מגיעות לתור
 * ששורד סגירה של האפליקציה.
 */
export function useDayAttendance(date) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['attendance', 'day', date], [date]);
  const query = useQuery({
    queryKey,
    queryFn: () => base44.entities.Attendance.filter({ date }, '-updated_date', 500),
  });

  // סימונים שטרם אושרו מהשרת: `${date}|${studentId}` -> שדות
  const [local, setLocal] = useState({});
  const [queue, setQueue] = useState(getQueueSnapshot);
  const wanted = useRef(new Map());
  const busy = useRef(new Set());

  /** ממזג שינויים לרשומות השמורות של היום, בלי לאבד שדות קיימים. */
  const mergeRecords = useCallback((patches) => {
    qc.setQueryData(queryKey, (old = []) => {
      const byId = new Map(patches.map((p) => [p.student_id, p]));
      const next = old.map((a) => {
        const patch = byId.get(a.student_id);
        byId.delete(a.student_id);
        return patch ? { ...a, ...patch } : a;
      });
      return [...next, ...byId.values()];
    });
  }, [qc, queryKey]);

  // גרפים ודוחות קוראים את הרשימה הכללית; מרעננים אותה כשכל השליחות הסתיימו.
  const refreshLists = useCallback(() => {
    if (busy.current.size === 0) qc.invalidateQueries({ queryKey: ['attendance'], exact: true });
  }, [qc]);

  // כשסימון יוצא מהתור (סונכרן) משאירים אותו על המסך עד לקריאה חוזרת מהשרת.
  const previousQueue = useRef(queue);
  useEffect(() => subscribeQueue((items) => {
    const left = new Set(items.map((e) => e.id));
    const synced = previousQueue.current.filter((e) => !left.has(e.id) && isQueued(e, date));
    previousQueue.current = items;
    setQueue(items);
    if (synced.length) {
      synced.forEach((e) => mergeRecords([{ student_id: e.payload.studentId, date, ...markFields(e.payload) }]));
      qc.invalidateQueries({ queryKey });
      refreshLists();
    }
  }), [qc, date, queryKey, mergeRecords, refreshLists]);

  const records = useMemo(() => {
    const map = {};
    // הרשימה ממוינת מהחדש לישן; אם יש כפילות ישנה, החדשה קובעת.
    (query.data || []).forEach((a) => { if (!map[a.student_id]) map[a.student_id] = a; });
    const patch = (id, fields) => { map[id] = { ...map[id], student_id: id, date, ...fields }; };
    queue.forEach((e) => { if (isQueued(e, date)) patch(e.payload.studentId, markFields(e.payload)); });
    Object.entries(local).forEach(([key, fields]) => {
      const [day, id] = key.split('|');
      if (day === date) patch(id, fields);
    });
    return map;
  }, [query.data, queue, local, date]);

  const clearLocal = useCallback((keys) => setLocal((old) => {
    const next = { ...old };
    keys.forEach((k) => delete next[k]);
    return next;
  }), []);

  const onRejected = useCallback(() => {
    toast.error('הנוכחות לא נשמרה. נסו שוב');
    qc.invalidateQueries({ queryKey });
  }, [qc, queryKey]);

  // שולח לתלמיד אחד, בקשה אחרי בקשה, תמיד את הסימון האחרון שנבחר.
  const pump = useCallback(async (studentId) => {
    const key = `${date}|${studentId}`;
    if (busy.current.has(key)) return;
    busy.current.add(key);
    try {
      while (wanted.current.has(key)) {
        const fields = wanted.current.get(key);
        wanted.current.delete(key);
        const payload = { studentId, date, ...fields };
        // אם כבר יש סימון ממתין לתלמיד — גם החדש נכנס לתור, כדי שהישן לא ידרוס אותו.
        if (!isOnline() || getQueueSnapshot().some((e) => isQueued(e, date, studentId))) {
          enqueueWrite('attendance', payload);
          if (isOnline()) flushQueue(OFFLINE_EXECUTORS);
          continue;
        }
        try {
          const saved = await OFFLINE_EXECUTORS.attendance(payload);
          await qc.cancelQueries({ queryKey });
          mergeRecords([{ ...saved, student_id: studentId, date, ...fields }]);
        } catch (err) {
          if (looksLikeNetworkError(err)) enqueueWrite('attendance', payload);
          else if (!wanted.current.has(key)) onRejected();
        }
      }
    } finally {
      busy.current.delete(key);
      clearLocal([key]);
      refreshLists();
    }
  }, [date, qc, queryKey, mergeRecords, clearLocal, onRejected, refreshLists]);

  /** סימון תלמיד: { status, justified?, justification_reason? } */
  const mark = useCallback((studentId, change) => {
    const key = `${date}|${studentId}`;
    const fields = markFields(change);
    // סימון שעוד לא נשלח מתמזג עם החדש, כדי שהצדקה לא תאבד בהקשה מהירה.
    wanted.current.set(key, { ...wanted.current.get(key), ...fields });
    setLocal((old) => ({ ...old, [key]: { ...old[key], ...fields } }));
    pump(studentId);
  }, [date, pump]);

  /**
   * סימון קבוצה בבת אחת. בלי overwrite לא נוגעים במי שכבר סומן — גם אם סומן
   * ממכשיר אחר. מחזיר true אם הסימון נשמר (בשרת או בתור המקומי).
   */
  const markMany = useCallback(async (studentIds, status, { overwrite = false } = {}) => {
    const inFlight = (id) => busy.current.has(`${date}|${id}`);
    if (overwrite) studentIds.filter(inFlight).forEach((id) => mark(id, { status }));
    const ids = studentIds.filter((id) => !inFlight(id) && (overwrite || !records[id]?.status));
    if (!ids.length) return true;
    const keys = ids.map((id) => `${date}|${id}`);
    keys.forEach((k) => busy.current.add(k));
    setLocal((old) => ({ ...old, ...Object.fromEntries(keys.map((k) => [k, { status }])) }));
    const enqueueAll = () => ids.forEach((id) => enqueueWrite('attendance', { studentId: id, date, status }));
    try {
      if (!isOnline() || getQueueSnapshot().some((e) => isQueued(e, date) && ids.includes(e.payload.studentId))) {
        enqueueAll();
        if (isOnline()) flushQueue(OFFLINE_EXECUTORS);
        return true;
      }
      const existing = await base44.entities.Attendance.filter({ date }, '-updated_date', 500);
      const current = new Map();
      existing.forEach((a) => { if (!current.has(a.student_id)) current.set(a.student_id, a); });
      const missing = ids.filter((id) => !current.has(id)).map((id) => ({ student_id: id, date, status }));
      if (missing.length) await base44.entities.Attendance.bulkCreate(missing);
      const changed = overwrite ? ids.map((id) => current.get(id)).filter((a) => a && a.status !== status) : [];
      for (const a of changed) await base44.entities.Attendance.update(a.id, { status });
      await qc.cancelQueries({ queryKey });
      qc.setQueryData(queryKey, existing);
      mergeRecords([...missing, ...changed.map((a) => ({ student_id: a.student_id, status }))]);
      return true;
    } catch (err) {
      // שליחה חוזרת בטוחה: ה-executor מעדכן רשומה קיימת במקום ליצור כפולה.
      if (looksLikeNetworkError(err)) { enqueueAll(); return true; }
      onRejected();
      return false;
    } finally {
      keys.forEach((k) => busy.current.delete(k));
      clearLocal(keys.filter((k) => !wanted.current.has(k)));
      ids.forEach((id) => { if (wanted.current.has(`${date}|${id}`)) pump(id); });
      refreshLists();
    }
  }, [records, date, qc, queryKey, mark, mergeRecords, clearLocal, onRejected, refreshLists, pump]);

  return {
    records, mark, markMany,
    isLoading: query.isLoading,
    isError: query.isError && !query.data,
    // אין נתוני שרת ליום הזה (למשל נפתח בלי חיבור) — הסימונים הקודמים לא ידועים.
    isMissing: !query.data && !query.isLoading,
    refetch: query.refetch,
  };
}
