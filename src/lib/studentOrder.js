/**
 * סדר רשימת התלמידים: לפי שם פרטי, משפחה, שם האב או מספר ברשימה, בשני הכיוונים.
 *
 * שדה השם הוא טקסט חופשי, ויש כיתות שבהן חלק מהשמות רשומים "פרטי משפחה" וחלק
 * "משפחה פרטי". אם לתלמידים יש מספר ברשימה (שנקבע בדרך כלל לפי א"ב של שם
 * המשפחה), הוא עוזר לזהות איזו מילה היא שם המשפחה.
 */

export const STUDENT_ORDERS = [
  { key: 'first', label: 'שם פרטי (א״ב)' },
  { key: 'family', label: 'שם משפחה' },
  { key: 'father', label: 'שם האב' },
  { key: 'number', label: 'מספר ברשימה' },
  { key: 'age', label: 'גיל (מהמבוגר)' },
];

const compareText = (a, b) => a.localeCompare(b, 'he');
const FAMILY_PREFIXES = new Set(['בן', 'בר', 'אבן', 'אבו', 'דה', 'הר']);

/** ערך משדה מיובא; "----" וכדומה נחשב לשדה ריק. */
function field(student, names) {
  const fields = student.custom_fields || {};
  const key = Object.keys(fields).find((k) => names.includes(k.replace(/[׳'"״.:]/g, '').trim()));
  const value = key ? String(fields[key] ?? '').trim() : '';
  return /[\p{L}\p{N}]/u.test(value) ? value : '';
}

export const fatherName = (s) => field(s, ['שם האב', 'שם אב', 'father_name']);
const motherName = (s) => field(s, ['שם האם', 'שם אם', 'mother_name']);
const listNumber = (s) => parseInt(field(s, ['מס', 'מספר', 'מספר ברשימה', 'number']), 10) || null;

function birthDay(s) {
  const raw = field(s, ['birth_date']);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(raw);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(raw);
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : [];
  if (!y) return null;
  return (y.length === 2 ? 2000 + Number(y) : Number(y)) * 10000 + Number(m) * 100 + Number(d);
}

const words = (s) => (s.name || '').trim().split(/\s+/).filter(Boolean);

function familyLast(parts) {
  const size = parts.length > 2 && FAMILY_PREFIXES.has(parts[parts.length - 2]) ? 2 : 1;
  if (parts.length < 2) return { family: parts.join(' '), given: parts.join(' ') };
  return { family: parts.slice(-size).join(' '), given: parts.slice(0, -size).join(' ') };
}

function familyFirst(parts) {
  const size = parts.length > 2 && FAMILY_PREFIXES.has(parts[0]) ? 2 : 1;
  return { family: parts.slice(0, size).join(' '), given: parts.slice(size).join(' ') };
}

/** מפה: מזהה תלמיד -> { family, given }. בלי מספרים ברשימה, המשפחה היא המילה האחרונה. */
export function splitNames(students) {
  const result = new Map(students.map((s) => [s.id, familyLast(words(s))]));
  const numbered = students.filter((s) => listNumber(s) && words(s).length > 1)
    .sort((a, b) => listNumber(a) - listNumber(b));
  if (numbered.length < 5) return result;

  const givenNames = new Set(students.flatMap((s) => `${fatherName(s)} ${motherName(s)}`.split(/\s+/)));
  const unlikely = (family) => (family.length <= 2 || givenNames.has(family) ? 3 : 0);

  // בוחרים לכל תלמיד צד אחד כך שרצף המשפחות יהיה כמה שיותר לפי א"ב.
  let paths = [{ cost: 0, breaks: 0, picks: [] }];
  numbered.forEach((s) => {
    const parts = words(s);
    paths = [familyLast(parts), familyFirst(parts)].map((pick, side) => {
      const options = paths.map((path) => {
        const previous = path.picks[path.picks.length - 1];
        const broken = previous && compareText(previous.family, pick.family) > 0 ? 1 : 0;
        return {
          cost: path.cost + broken * 10 + side + unlikely(pick.family),
          breaks: path.breaks + broken,
          picks: [...path.picks, pick],
        };
      });
      return options.reduce((best, o) => (o.cost < best.cost ? o : best));
    });
  });
  const best = paths.reduce((a, b) => (b.cost < a.cost ? b : a));
  // המספרים לא לפי א"ב של המשפחה — אין מה ללמוד מהם.
  if (best.breaks > numbered.length * 0.15) return result;
  numbered.forEach((s, i) => result.set(s.id, best.picks[i]));
  return result;
}

/** אילו סוגי מיון אפשריים לפי הנתונים שיש בפועל. */
export function availableOrders(students) {
  const has = { father: fatherName, number: listNumber, age: birthDay };
  return STUDENT_ORDERS.filter((o) => !has[o.key] || students.some(has[o.key]));
}

/**
 * מחזיר [{ student, label }] בסדר המבוקש. label הוא השם כפי שכדאי להציג באותו
 * סדר (משפחה תחילה במיון לפי משפחה). מי שחסר לו הנתון תמיד בסוף.
 */
export function orderStudents(students, { by, desc }) {
  const names = splitNames(students);
  const familyLeads = by === 'family' || by === 'number';
  const keyOf = {
    first: (s) => names.get(s.id).given,
    family: (s) => names.get(s.id).family,
    father: fatherName,
    number: listNumber,
    age: birthDay,
  }[by];
  const rows = students.map((student) => {
    const { family, given } = names.get(student.id);
    const full = words(student).length < 2 ? student.name || '' : familyLeads ? `${family} ${given}` : `${given} ${family}`;
    return { student, label: full, key: keyOf(student) };
  });
  const compare = (a, b) => (typeof a.key === 'number' ? a.key - b.key : compareText(a.key, b.key)) || compareText(a.label, b.label);
  const known = rows.filter((r) => r.key).sort(compare);
  if (desc) known.reverse();
  return [...known, ...rows.filter((r) => !r.key)].map(({ student, label }) => ({ student, label }));
}
