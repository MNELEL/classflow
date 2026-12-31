import { useCallback, useMemo, useState } from 'react';
import { availableOrders, orderStudents } from '@/lib/studentOrder';

// הבחירה נשמרת במכשיר ומשותפת למסך "היום" ולמסך הנוכחות.
const STORAGE_KEY = 'student-order:v1';
const DEFAULT = { by: 'first', desc: false };

function readSaved() {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return DEFAULT;
  }
}

export function useStudentOrder(students) {
  const [saved, setSaved] = useState(readSaved);
  const options = useMemo(() => availableOrders(students), [students]);
  const by = options.some((o) => o.key === saved.by) ? saved.by : DEFAULT.by;
  const { desc } = saved;
  const rows = useMemo(() => orderStudents(students, { by, desc }), [students, by, desc]);

  const change = useCallback((patch) => setSaved((old) => {
    const next = { ...old, ...patch };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* הבחירה תישאר עד רענון */ }
    return next;
  }), []);

  return { rows, by, desc, options, change };
}
