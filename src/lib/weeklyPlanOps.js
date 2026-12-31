/**
 * שינוי בודד במערכת השבועית: הוספה, מחיקה או העברה של שיעור. שומרים את השינוי
 * ולא את כל השבוע, כדי ששליחה מאוחרת מהתור לא תדרוס שיעורים שנוספו בינתיים.
 * כל פעולה אפשר להחיל פעמיים בלי נזק.
 */
export function applyPlanOp(days, op) {
  const without = (id) => (days || []).map((d) => ({ ...d, items: (d.items || []).filter((i) => i.id !== id) }));
  const put = (list, day, item) => (list.some((d) => d.day_key === day)
    ? list.map((d) => (d.day_key === day ? { ...d, items: [...d.items, item] } : d))
    : [...list, { day_key: day, items: [item] }]);

  if (op.type === 'add') return put(without(op.item.id), op.day, op.item);
  if (op.type === 'remove') return without(op.id);
  if (op.type === 'move') {
    const item = (days || []).flatMap((d) => d.items || []).find((i) => i.id === op.id);
    return item ? put(without(op.id), op.day, { ...item, hour: op.hour }) : (days || []);
  }
  return days || [];
}
