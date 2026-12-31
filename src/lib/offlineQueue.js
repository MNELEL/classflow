/**
 * תור סנכרון offline לכתיבות לא-רגישות (נוכחות, ציונים, אירועים, מערכת שבועית).
 *
 * החלטה מכוונת: ה-service worker (vite.config.js) לא מאחסן תגובות API בכלל,
 * כדי שמורה לא יפעל על מידע מיושן. התור הזה לא סותר את זה — הוא לא שומר
 * תגובות קריאה, רק פעולות כתיבה שהמורה עצמו יזם וטרם הצליחו להישלח.
 * ברגע שהחיבור חוזר, כל פעולה ממתינה נשלחת בדיוק פעם אחת, לפי סדר היצירה.
 *
 * סוגי כתיבה נתמכים: 'attendance' | 'grade' | 'school_event' | 'weekly_plan' | 'reward'.
 * נוכחות/ציונים/אירועים/מערכת שבועית נבחרו כי הם פעולות שמורה יחיד
 * יוזם (לא משותפות בין מורים) או עם אפשרות upsert פשוטה לפי מפתח יחיד (תאריך
 * לנוכחות, שבוע למערכת) מבלי בדיקת קונפליקט מורכבת. לא מיועד להערות משמעת,
 * פרטי תלמיד רגישים או כל דבר שדורש בדיקת קונפליקט מורכבת (שני מורים
 * ערכים את אותו הרשומה בו-זמנית).
 */

const STORAGE_KEY = 'offline-write-queue:v1';
const listeners = new Set();

function readQueue() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // localStorage מלא או חסום — הפעולה כבר בוצעה בזיכרון, רק לא תשרוד רענון.
  }
  listeners.forEach((fn) => fn(items));
}

export function subscribeQueue(fn) {
  listeners.add(fn);
  fn(readQueue());
  return () => listeners.delete(fn);
}

export function getQueueSnapshot() {
  return readQueue();
}

/**
 * מוסיף פעולה לתור. kind הוא 'attendance' | 'grade'. payload הוא הפרמטרים
 * המדויקים שה-executor (ראה flushQueue) צריך כדי לבצע את הכתיבה בפועל.
 */
export function enqueueWrite(kind, payload) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    payload,
    created_at: new Date().toISOString(),
    attempts: 0,
  };
  const next = [...readQueue(), entry];
  writeQueue(next);
  return entry.id;
}

export function removeFromQueue(id) {
  writeQueue(readQueue().filter((e) => e.id !== id));
}

export function queueLength() {
  return readQueue().length;
}

/**
 * מריץ את כל התור, פעולה-פעולה, לפי סדר יצירה. executors הוא מיפוי
 * kind -> async function(payload) שמבצע את הכתיבה האמיתית מול base44.
 * פעולה שנכשלת (עדיין אין רשת, או שגיאת שרת) נשארת בתור לניסיון הבא;
 * פעולה שהצליחה מוסרת מיד, כדי שרענון עמוד לא ישלח אותה פעמיים.
 */
let activeFlush = null;

export function flushQueue(executors) {
  // כמה רכיבים מאזינים לחזרת החיבור. ריצה אחת בכל רגע — אחרת אותה פעולה נשלחת פעמיים.
  if (activeFlush) return activeFlush.then(() => ({ sent: 0, failed: 0 }));
  activeFlush = runFlush(executors).finally(() => { activeFlush = null; });
  return activeFlush;
}

async function runFlush(executors) {
  let sent = 0;
  let failed = 0;
  const rejected = new Set();

  // קוראים את התור מחדש בכל סיבוב, כדי לכלול גם פעולות שנוספו תוך כדי השליחה.
  for (;;) {
    // סוג בלי executor רשום לא נועל את התור — פשוט מדלגים עליו.
    const entry = readQueue().find((e) => executors[e.kind] && !rejected.has(e.kind));
    if (!entry) break;
    try {
      await executors[entry.kind](entry.payload);
      removeFromQueue(entry.id);
      sent += 1;
    } catch (err) {
      failed += 1;
      // משאירים בתור; ניסיון הבא (חיבור חוזר, או flush ידני) ינסה שוב.
      if (looksLikeNetworkError(err)) break;
      // השרת דחה: עוצרים רק את הסוג הזה (כדי לשמור על הסדר בתוכו), והשאר ממשיך.
      rejected.add(entry.kind);
    }
  }

  return { sent, failed };
}

/** האם השגיאה נראית כמו נפילת רשת (ולא דחייה אמיתית של השרת). */
export function looksLikeNetworkError(err) {
  const message = err?.message?.toLowerCase?.() || '';
  return message.includes('network') || message.includes('fetch') || err?.name === 'TypeError';
}

export function isOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}
