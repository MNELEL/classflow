import { base44 } from '@/api/base44Client';

/**
 * מקור אמת אחד לביצוע בפועל של כתיבות מהתור המקומי (offlineQueue).
 * כל מי שמריץ flushQueue חייב להשתמש במיפוי הזה, כדי שאף סוג פעולה לא יידלג.
 */
export const OFFLINE_EXECUTORS = {
  // upsert: ייתכן שכבר קיימת רשומה לאותו תלמיד ויום.
  attendance: async ({ studentId, date, status, justified, justification_reason }) => {
    const existing = await base44.entities.Attendance.filter({ student_id: studentId, date });
    const payload = { status };
    if (justified !== undefined) payload.justified = justified;
    if (justification_reason !== undefined) payload.justification_reason = justification_reason;
    if (existing[0]) return base44.entities.Attendance.update(existing[0].id, payload);
    return base44.entities.Attendance.create({ student_id: studentId, date, ...payload });
  },
  grade: async (data) => base44.entities.Grade.create(data),
  school_event: async (data) => base44.entities.SchoolEvent.create(data),
  weekly_plan: async ({ mode, id, payload }) => {
    if (mode === 'update') return base44.entities.WeeklyPlan.update(id, payload);
    return base44.entities.WeeklyPlan.create(payload);
  },
  reward: async (data) => base44.entities.Reward.create(data),
};

/** האם השגיאה נראית כמו נפילת רשת (ולא דחייה אמיתית של השרת). */
export function looksLikeNetworkError(err) {
  const message = err?.message?.toLowerCase?.() || '';
  return message.includes('network') || message.includes('fetch') || err?.name === 'TypeError';
}
