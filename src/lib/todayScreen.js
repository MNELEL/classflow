/**
 * לוגיקה טהורה של מסך "היום": מחזור סטטוס נוכחות, צלצולים ותאריך עברי.
 */
import { HDate, HebrewCalendar, flags } from '@hebcal/core';
import { parashaForWeek, weekStartOf } from '@/lib/parasha';

export const STATUS_CYCLE = ['present', 'absent', 'late'];

export const PLUS_REASONS = ['השתתפות מצוינת', 'עבודה טובה', 'עזרה לחבר', 'שיפור ניכר', 'עמידה במשימה'];
export const MINUS_REASONS = ['הפרעה בשיעור', 'חוסר ציוד', 'אי עמידה במשימה'];

const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

/** הסטטוס הבא בהקשה. תלמיד שטרם סומן מתחיל ב"נוכח". */
export function nextStatus(current) {
  return STATUS_CYCLE[(STATUS_CYCLE.indexOf(current) + 1) % STATUS_CYCLE.length];
}

export function countStatuses(students, statusOf) {
  const counts = { present: 0, absent: 0, late: 0, unmarked: 0 };
  students.forEach((s) => { counts[statusOf(s.id) || 'unmarked'] += 1; });
  return counts;
}

function toMinutes(time) {
  const m = /^(\d{1,2}):(\d{2})/.exec(time || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** הצלצול האחרון שהיה היום והצלצול הבא, מתוך הצלצולים הפעילים ליום הזה. */
export function bellStatus(bells, now) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const today = bells
    .filter((b) => b.is_active !== false && b.days?.includes(now.getDay()))
    .map((b) => ({ ...b, minutes: toMinutes(b.time) }))
    .filter((b) => b.minutes !== null)
    .sort((a, b) => a.minutes - b.minutes);
  const last = today.filter((b) => b.minutes <= nowMinutes).pop() || null;
  const next = today.find((b) => b.minutes > nowMinutes) || null;
  return { last, next, minutesToNext: next ? next.minutes - nowMinutes : null, hasBells: today.length > 0 };
}

export function formatMinutes(total) {
  if (total === 1) return 'דקה';
  if (total < 60) return `${total} דק׳`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hours = h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
  return m ? `${hours} ו־${m} דק׳` : hours;
}

const stripNikud = (s) => s.replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '');

/** כותרת היום: יום בשבוע, תאריך עברי, פרשה ומועדים (לוח ארץ ישראל). */
export function dayInfo(now) {
  const hd = new HDate(now);
  let holidays = [];
  try {
    holidays = (HebrewCalendar.getHolidaysOnDate(hd, true) || [])
      .filter((ev) => !(ev.getFlags() & flags.MODERN_HOLIDAY))
      .map((ev) => stripNikud(ev.render('he-x-NoNikud')));
  } catch {
    holidays = [];
  }
  const parasha = parashaForWeek(weekStartOf(now));
  return {
    weekday: now.getDay() === 6 ? 'שבת' : `יום ${WEEKDAYS[now.getDay()]}`,
    hebrewDate: stripNikud(hd.renderGematriya(true)),
    parasha: parasha ? stripNikud(parasha) : null,
    holidays: [...new Set(holidays)],
  };
}
