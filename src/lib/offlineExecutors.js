import { base44 } from '@/api/base44Client';
import {
  enqueueWrite, flushQueue, getQueueSnapshot, isOnline, looksLikeNetworkError,
} from '@/lib/offlineQueue';
import { applyPlanOp } from '@/lib/weeklyPlanOps';

export { looksLikeNetworkError };

/** קורא את השבוע העדכני מהשרת ומחיל עליו שינוי אחד. */
async function writePlanOp({ week_start, plan_id, op }) {
  const plans = await base44.entities.WeeklyPlan.filter({ week_start });
  const plan = plans.find((p) => p.id === plan_id) || plans[0];
  const days = applyPlanOp(plan?.days, op);
  if (plan) return base44.entities.WeeklyPlan.update(plan.id, { days });
  return base44.entities.WeeklyPlan.create({ week_start, days });
}

// שינויים במערכת נכתבים אחד אחרי השני, כי כל אחד מתחיל מקריאת המצב הקיים.
let lastPlanWrite = Promise.resolve();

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
  weekly_plan: async ({ mode, id, payload, ...change }) => {
    if (change.op) {
      const run = lastPlanWrite.then(() => writePlanOp(change));
      lastPlanWrite = run.catch(() => {});
      return run;
    }
    // פעולות שנשמרו במכשיר לפני שעברנו לשמור שינוי בודד.
    if (mode === 'update') return base44.entities.WeeklyPlan.update(id, payload);
    return base44.entities.WeeklyPlan.create(payload);
  },
  reward: async (data) => base44.entities.Reward.create(data),
};

/**
 * שליחה מיידית, או שמירה בתור המקומי כשאין חיבור. מחזיר { queued: true } אם נשמר
 * בתור. דחייה אמיתית של השרת נזרקת הלאה. מוטציה שמשתמשת בזה צריכה
 * networkMode: 'always', אחרת react-query משהה אותה בניתוק והיא לא מגיעה לתור.
 */
export async function sendOrQueue(kind, payload) {
  // אם כבר ממתינות פעולות מאותו סוג, גם החדשה נכנסת אחריהן כדי לשמור על הסדר.
  const waiting = getQueueSnapshot().some((e) => e.kind === kind);
  if (isOnline() && !waiting) {
    try {
      return await OFFLINE_EXECUTORS[kind](payload);
    } catch (err) {
      if (!looksLikeNetworkError(err)) throw err;
    }
  }
  enqueueWrite(kind, payload);
  if (waiting && isOnline()) flushQueue(OFFLINE_EXECUTORS);
  return { queued: true };
}
