import { base44 } from '@/api/base44Client';

// אותה רשימת ישויות "בבעלות המשתמש" כמו ב-accountCleanup.js, כדי שהייצוא
// יכלול בדיוק את מה שהמחיקה הייתה מוחקת - שום דבר פחות, שום דבר יותר.
const USER_OWNED_ENTITIES = [
  'Student',
  'LibraryItem',
  'HomeworkAssignment',
  'BehaviorEvent',
  'FastFeedback',
  'ClassroomRaffle',
  'Worksheet',
  'Exam',
  'Grade',
  'SeatingArrangement',
  'SeatHistory',
  'Attendance',
  'WeeklyPlan',
  'StudyPlan',
  'BellSchedule',
  'SchoolEvent',
  'SharedLesson',
  'WeeklyBulletin',
  'TeacherSettings',
  'TeacherStyleProfile',
  'Task',
  'CurriculumWeek',
  'Reward',
  'Campaign',
  'ParentContact',
  'StudentPortfolioItem',
  'LessonPlan',
  'LessonCategory',
];

/**
 * מייצא את כל הנתונים של המשתמש המחובר מכל הישויות הרלוונטיות.
 * פעולת קריאה בלבד - לא משנה ולא מוחקת כלום. מיועד לגיבוי/העברה ידנית
 * לפלטפורמה אחרת.
 * @param {{id: string}} user
 * @returns {Promise<{exported_at: string, data: Record<string, any[]>, errors: Record<string, string>}>}
 */
export async function exportAllUserData(user) {
  if (!user?.id) throw new Error('משתמש לא מחובר');

  const filter = { created_by_id: user.id };
  const data = {};
  const errors = {};

  await Promise.all(
    USER_OWNED_ENTITIES.map(async (name) => {
      try {
        const entity = base44.entities[name];
        if (!entity) {
          errors[name] = 'ישות לא זמינה';
          return;
        }
        data[name] = await readAll(entity, filter);
      } catch (err) {
        // רשימה חלקית לא נשמרת בשקט: היא מדווחת כשגיאה
        errors[name] = err?.message || 'שגיאה לא ידועה';
        data[name] = [];
      }
    })
  );

  return {
    exported_at: new Date().toISOString(),
    data,
    errors,
  };
}

const PAGE_SIZE = 200;

/** קורא את כל הרשומות עמוד אחר עמוד. קריאה אחת בלי מגבלה מחזירה רק חלק מרשימות ארוכות. */
async function readAll(entity, filter) {
  const byId = new Map();
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const page = await entity.filter(filter, 'created_date', PAGE_SIZE, skip);
    page.forEach((row) => byId.set(row.id, row));
    if (page.length < PAGE_SIZE) return [...byId.values()];
  }
}

/** מפעיל הורדה של אובייקט JSON בדפדפן, בשם הקובץ הנתון. */
export function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
