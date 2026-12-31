// מפת המערכת — מקור אמת אחד לפריטים המוצגים ב-/map ולייצוא ה-PDF.
// מבנה דו-רמתי: MAP_SUPER_CATEGORIES (קטגוריות-על → קטגוריות-משנה → פריטים)
// משמש את המסך; MAP_SECTIONS השטוח נשמר לתאימות לאחור עם exportSystemMapPdf
// וכל צרכן אחר שמצפה למערך סקציות שטוח { title, items }.
// כל פריט: path בפועל באפליקציה, תווית, ותיאור קצר (sub) של מה עושים במסך.
// adminOnly = מוצג רק למשתמש עם role === 'admin'.

// הגדרת הפריטים הבסיסית — כל קטגוריית-משנה היא { title, items[] }.
const SUBCATEGORIES = [
  {
    title: 'ניהול הכיתה יום־יום',
    items: [
      { path: '/', label: 'דשבורד', sub: 'תמונת מצב יומית — מה קורה היום בכיתה שלך' },
      { path: '/today', label: 'היום', sub: 'מסך מהיר לנייד: נוכחות, נקודות והצלצול הבא' },
      { path: '/weekly-schedule', label: 'לוח שבועי', sub: 'מערכי שיעור לפי ימים ושעות, כולל לוח עברי' },
      { path: '/seating', label: 'סידור הושבה', sub: 'קביעת מקומות ישיבה לפני השיעור, כולל אילוצים' },
      { path: '/daily-summary', label: 'סיכום יומי', sub: 'מה קרה היום — סיכום מוכן להדפסה או לשליחה להורים' },
      { path: '/weekly-communication', label: 'תקשורת שבועית', sub: 'חוברת קשר, דף הורים ודף קשר מוסדי במקום אחד' },
      { path: '/school-calendar', label: 'לוח שנה בית ספרי', sub: 'שעות לימוד, סיום מוקדם וימים ללא לימודים' },
      { path: '/events', label: 'לוח אירועים', sub: 'מבחנים, ימי הולדת ואירועי כיתה במקום אחד' },
    ],
  },
  {
    title: 'הערכה, ציונים ומבחנים',
    items: [
      { path: '/creation-center?tab=exam', label: 'הרכבת מבחן', sub: 'יצירת מבחן מותאם מבנק השאלות, בלחיצה אחת' },
      { path: '/exam-scanner', label: 'סורק מבחנים', sub: 'העלאת מבחן סרוק וניקוד אוטומטי בעזרת בינה מלאכותית' },
      { path: '/exams', label: 'הערכות ומבחנים', sub: 'ניהול מבחנים, הזנת ציונים וסטטוס' },
      { path: '/grades', label: 'ציונים', sub: 'הזנה ומעקב ציונים לפי מקצוע' },
      { path: '/analytics', label: 'אנליטיקת כיתה', sub: 'מגמות ציונים והתפלגות לאורך זמן' },
      { path: '/reports', label: 'דוחות מעקב', sub: 'דוחות התקדמות מוכנים להדפסה ולתיק התלמיד' },
      { path: '/monthly-reports', label: 'דוח חודשי מרוכז', sub: 'ציונים והערות מורים לפי כיתה, עם מסך אישור לפני שליחה' },
      { path: '/certificates', label: 'תעודות PDF', sub: 'הפקת תעודות בעברית מלאה עם הלוגו והכותרת של המוסד' },
      { path: '/teacher-insights', label: 'תובנות', sub: 'מגמות רוחביות בציונים, נוכחות והתנהגות לאורך זמן' },
    ],
  },
  {
    title: 'מוטיבציה ומעורבות כיתתית',
    items: [
      { path: '/gamification', label: 'גמיפיקציה', sub: 'מבצעים, נקודות וטבלת מובילים שמעודדים התמדה' },
      { path: '/raffle', label: 'הגרלות בכיתה', sub: 'הגרלת תלמיד, קבוצות או סדר אקראי — הוגן ומהנה' },
      { path: '/fast-feedback', label: 'משוב מהיר', sub: 'שליחת משוב מיידי לתלמיד באימוג׳י ובהודעה קצרה' },
      { path: '/behavior-timeline', label: 'ציר התנהגות', sub: 'תיעוד אירועי התנהגות לאורך זמן, לכל תלמיד' },
      { path: '/sound-board', label: 'לוח צלילים', sub: 'ספריית צלילים לאירועים במערכת, כולל העלאת צליל משלך' },
      { path: '/bell-schedule', label: 'לוח צלצולים', sub: 'תזמון צלצולי שיעור והפסקות לאורך יום הלימודים' },
    ],
  },
  {
    title: 'קשר עם ההורים',
    items: [
      { path: '/parents', label: 'הורים', sub: 'תקשורת ושיתוף חומרים עם ההורים' },
      { path: '/student-view', label: 'תצוגת תלמיד', sub: 'המסך כפי שהתלמיד וההורה רואים — לבדיקה לפני שיתוף' },
      { path: '/weekly-attendance-report', label: 'דוח נוכחות שבועי', sub: 'סיכום נוכחות שבועי מוכן לשליחה' },
      { path: '/monthly-attendance-report', label: 'דוח נוכחות חודשי', sub: 'סיכום נוכחות חודשי לפי תלמיד' },
      { path: '/birthdays-report', label: 'דוח ימי הולדת', sub: 'רשימת ימי הולדת קרובים בכיתה' },
    ],
  },
  {
    title: 'חומרי הוראה וכלי שיעור',
    items: [
      { path: '/library', label: 'ספרייה', sub: 'חומרי לימוד, תמלולים ומצגות — שמורים ומסודרים לפי נושא' },
      { path: '/templates', label: 'ספריית תבניות', sub: 'תבניות מוכנות לתעודות ולעלונים' },
      { path: '/creation-center?tab=bank', label: 'בנק שאלות', sub: 'בנק שאלות לפי מקצוע ונושא — לשיעור, לחזרה ולמבחן' },
      { path: '/creation-center?tab=create', label: 'מרכז יצירה', sub: 'סיכומים, משימות, דפי עבודה ומבחנים עם AI' },
      { path: '/lesson-analyzer', label: 'ניתוח שיעורים', sub: 'סיכום, תמלול וחומרי לימוד משיעור מוקלט' },
      { path: '/study-plan-generator', label: 'מחולל תוכניות לימוד', sub: 'יצירת תוכנית לימודים שבועית עם בינה מלאכותית' },
      { path: '/curriculum', label: 'תכנון תוכנית לימודים', sub: 'תכנון שבועי ויעדי לימוד לפי מקצוע' },
      { path: '/toolkit', label: 'ארגז כלים לשיעור', sub: 'טיימר, בוחר אקראי, מדד רעש וכרטיסיות — לשימוש מיידי בכיתה' },
      { path: '/homework', label: 'שיעורי בית', sub: 'הקצאת משימות ומעקב הגשות' },
      { path: '/weekly-tasks', label: 'משימות שבועיות', sub: 'ריכוז משימות לאורך השבוע' },
      { path: '/tasks-hub', label: 'ריכוז משימות', sub: 'כל המשימות הפתוחות במקום אחד' },
    ],
  },
  {
    title: 'תלמידים וייבוא',
    items: [
      { path: '/students', label: 'תיק תלמיד', sub: 'רשימת תלמידים והפרופיל האישי של כל תלמיד' },
      { path: '/ingest', label: 'העלאת קבצים', sub: 'תמונות, PDF ואודיו לניתוח וייבוא אוטומטי' },
      { path: '/attendance', label: 'נוכחות', sub: 'דיווח ומעקב נוכחות יומי' },
    ],
  },
  {
    title: 'סגנון הוראה ופיתוח מקצועי',
    items: [
      { path: '/teacher-style', label: 'סגנון הוראה שלי', sub: 'בינה מלאכותית לומדת את הסגנון הייחודי שלך' },
      { path: '/teaching-style-dashboard', label: 'דשבורד סגנון הוראה', sub: 'תובנות מצטברות על אופן ההוראה שלך' },
    ],
  },
  {
    title: 'הגדרות ואבטחה',
    items: [
      { path: '/settings', label: 'הגדרות', sub: 'קוד PIN, מיתוג ועיצוב — הכול במקום אחד' },
      { path: '/history', label: 'היסטוריית פעולות', sub: 'יומן פעולות שבוצעו במערכת' },
    ],
  },
  {
    title: 'ניהול (למנהל בלבד)',
    adminOnlySection: true,
    items: [
      { path: '/admin', label: 'לוח ניהול', sub: 'ניהול מורים, כיתות והרשאות', adminOnly: true },
      { path: '/admin-overview', label: 'סקירה כללית', sub: 'תמונת מצב על כלל המורים והכיתות', adminOnly: true },
      { path: '/teacher-insights', label: 'תובנות מורים', sub: 'מגמות והתקדמות ברמת המוסד', adminOnly: true },
      { path: '/creation-center?tab=create', label: 'מרכז יצירה', sub: 'כלי יצירה מנוהלים למנהל', adminOnly: true },
      { path: '/creation-center?tab=admin', label: 'מרכז יצירה — ניהול', sub: 'מחוללים, עדכונים כלליים וסנכרון למנהל', adminOnly: true },
    ],
  },
];

// קטגוריות-העל: מקבצות את קטגוריות-המשנה לרמה עליונה כדי לצמצם עומס ויזואלי.
export const MAP_SUPER_CATEGORIES = [
  {
    title: 'ניהול הכיתה והיומיום',
    subs: ['ניהול הכיתה יום־יום', 'מוטיבציה ומעורבות כיתתית'],
  },
  {
    title: 'הערכה, ציונים ומבחנים',
    subs: ['הערכה, ציונים ומבחנים'],
  },
  {
    title: 'קשר הורים ותקשורת',
    subs: ['קשר עם ההורים'],
  },
  {
    title: 'חומרי הוראה, כלים ותכנון',
    subs: ['חומרי הוראה וכלי שיעור', 'תלמידים וייבוא', 'סגנון הוראה ופיתוח מקצועי'],
  },
  {
    title: 'הגדרות, אבטחה וניהול',
    subs: ['הגדרות ואבטחה', 'ניהול (למנהל בלבד)'],
  },
];

// מפה מהירה: כותרת קטגוריית-משנה → האובייקט שלה (כולל adminOnlySection).
const SUB_BY_TITLE = Object.fromEntries(SUBCATEGORIES.map(s => [s.title, s]));

// בונה את המבנה הדו-רמתי המלא עם סינון admin על פי המשתמש.
export function getMapTree(isAdmin) {
  return MAP_SUPER_CATEGORIES
    .map((sup) => {
      const subs = sup.subs
        .map((t) => SUB_BY_TITLE[t])
        .filter(Boolean)
        .filter((s) => !s.adminOnlySection || isAdmin)
        .map((s) => {
          const items = s.items.filter((it) => !it.adminOnly || isAdmin);
          return { title: s.title, items };
        })
        .filter((s) => s.items.length > 0);
      return { title: sup.title, subs };
    })
    .filter((sup) => sup.subs.length > 0);
}

// גישה נוחה לכל הפריטים השטוחים (לספירה/חיפוש).
export function getAllMapItems(isAdmin) {
  return SUBCATEGORIES
    .filter((s) => !s.adminOnlySection || isAdmin)
    .flatMap((s) => s.items.filter((it) => !it.adminOnly || isAdmin));
}

// תאימות לאחור: ייצוא שטוח של כל הסקציות (ל- exportSystemMapPdf וכל צרכן ישן).
// עובר רק על קטגוריות-המשנה הגלויות למשתמש.
export const MAP_SECTIONS = SUBCATEGORIES;