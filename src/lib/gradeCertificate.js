// Pure logic behind the "תעודת ציונים" certificate: which dates belong to each
// school term, and how a student's scores become per-subject averages.

export const GRADE_PERIODS = {
  a: { label: 'מחצית א׳', title: 'תעודת מחצית א׳' },
  b: { label: 'מחצית ב׳', title: 'תעודת מחצית ב׳' },
  year: { label: 'שנתי', title: 'תעודת סוף שנה' },
};

const hebrewFmt = new Intl.DateTimeFormat('en-US-u-ca-hebrew', { day: 'numeric', month: 'long' });

function hebrewParts(date) {
  const parts = Object.fromEntries(hebrewFmt.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: Number(parts.day), month: parts.month };
}

// Noon avoids any daylight-saving edge when stepping day by day.
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Nearest date from `from`, stepping by `step` days, on 1 of the given Hebrew month. */
function findMonthStart(from, step, isMonth) {
  for (let i = 0, d = addDays(from, 0); i < 400; i++, d = addDays(d, step)) {
    const { day, month } = hebrewParts(d);
    if (day === 1 && isMonth(month)) return d;
  }
  return null;
}

/**
 * Default date range of a term in the school year containing `now`.
 * The year runs from 1 Elul to the end of Av; term B opens on 1 Adar
 * (Adar I in a leap year). The teacher can change the dates on screen.
 */
export function getDefaultRange(period, now = new Date()) {
  const isElul = (m) => m === 'Elul';
  const yearStart = findMonthStart(now, -1, isElul);
  const yearEnd = addDays(findMonthStart(addDays(yearStart, 1), 1, isElul), -1);
  const termB = findMonthStart(yearStart, 1, (m) => m.startsWith('Adar'));
  return {
    start: toISO(period === 'b' ? termB : yearStart),
    end: toISO(period === 'a' ? addDays(termB, -1) : yearEnd),
  };
}

function toEntry(studentId, subject, name, score, maxScore, date) {
  const max = Number(maxScore) || 100;
  const value = score === null || score === undefined || score === '' ? NaN : Number(score);
  if (!studentId || !Number.isFinite(value)) return null;
  return {
    student_id: studentId,
    subject: (subject || '').trim() || 'כללי',
    name: (name || '').trim(),
    percent: (value / max) * 100,
    date: (date || '').slice(0, 10),
  };
}

/**
 * Scores live in two places: Grade records (grades screen, imports, scanner)
 * and the `scores` list inside each Exam (exams screen). Merge them, counting
 * a test that was entered in both places only once.
 */
export function collectScores(grades = [], exams = []) {
  const entries = grades.map((g) => toEntry(g.student_id, g.subject, g.test_name, g.score, g.max_score, g.date)).filter(Boolean);
  const keyOf = (e) => [e.student_id, e.subject, e.name, e.date].join('|');
  const seen = new Set(entries.filter((e) => e.name).map(keyOf));
  for (const exam of exams) {
    for (const s of exam.scores || []) {
      const entry = toEntry(s.student_id, exam.subject, exam.title, s.score, exam.max_score, exam.date);
      if (entry && !seen.has(keyOf(entry))) entries.push(entry);
    }
  }
  return entries;
}

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/**
 * Per-student summary for the range (inclusive). The overall average is the
 * average of the subject averages, so every subject weighs the same.
 * Returns { [student_id]: { subjects: [{ name, average, count }], overall, count } }
 */
export function summarizeByStudent(entries, { start, end }) {
  const byStudent = {};
  for (const e of entries) {
    if (!e.date || e.date < start || e.date > end) continue;
    const subjects = (byStudent[e.student_id] ||= new Map());
    if (!subjects.has(e.subject)) subjects.set(e.subject, []);
    subjects.get(e.subject).push(e.percent);
  }
  return Object.fromEntries(Object.entries(byStudent).map(([id, map]) => {
    const subjects = [...map]
      .map(([name, list]) => ({ name, average: mean(list), count: list.length }))
      .sort((a, b) => a.name.localeCompare(b.name, 'he'));
    return [id, {
      subjects,
      overall: mean(subjects.map((s) => s.average)),
      count: subjects.reduce((n, s) => n + s.count, 0),
    }];
  }));
}

/** 90 → "90", 91.25 → "91.3" */
export function formatAverage(n) {
  return String(Math.round(n * 10) / 10);
}
