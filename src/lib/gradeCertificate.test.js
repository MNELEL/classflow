import { describe, expect, it } from 'vitest';
import { collectScores, formatAverage, getDefaultRange, summarizeByStudent } from './gradeCertificate';
import { toHebrewDate } from './hebrewDate';

const at = (iso) => new Date(`${iso}T12:00:00`);

describe('getDefaultRange', () => {
  it.each(['2026-12-31', '2027-05-10', '2026-02-01', '2025-09-01', '2024-01-15'])('covers the year with no gap or overlap (%s)', (iso) => {
    const now = at(iso);
    const [a, b, year] = ['a', 'b', 'year'].map((p) => getDefaultRange(p, now));
    expect(a.start).toBe(year.start);
    expect(b.end).toBe(year.end);
    const next = at(a.end);
    next.setDate(next.getDate() + 1);
    expect(at(b.start).toDateString()).toBe(next.toDateString());
    expect(year.start <= iso && iso <= year.end).toBe(true);
    expect(toHebrewDate(at(year.start))).toBe('א׳ אלול');
    expect(toHebrewDate(at(b.start))).toMatch(/^א׳ אדר/);
  });

  it('starts a new year on 1 Elul itself', () => {
    const { start } = getDefaultRange('a', at('2026-12-31'));
    expect(getDefaultRange('a', at(start)).start).toBe(start);
  });
});

describe('collectScores + summarizeByStudent', () => {
  const range = { start: '2026-09-01', end: '2027-01-31' };
  const grade = (o) => ({ student_id: 's1', subject: 'גמרא', score: 90, max_score: 100, date: '2026-10-01', ...o });

  it('normalizes by max score and weighs subjects equally', () => {
    const entries = collectScores([grade({}), grade({ score: 8, max_score: 10 }), grade({ subject: 'חומש ', score: 100 })]);
    const { s1 } = summarizeByStudent(entries, range);
    expect(s1.subjects).toEqual([{ name: 'גמרא', average: 85, count: 2 }, { name: 'חומש', average: 100, count: 1 }]);
    expect(s1.overall).toBe(92.5);
  });

  it('includes both range edges and leaves out other or missing dates', () => {
    const entries = collectScores([grade({ date: range.start }), grade({ date: `${range.end}T10:00` }), grade({ date: '2027-02-01' }), grade({ date: undefined })]);
    expect(summarizeByStudent(entries, range).s1.count).toBe(2);
  });

  it('reads exam scores, skips empty ones, keeps zero, and does not count a test twice', () => {
    const exam = { title: 'מבחן א', subject: 'גמרא', date: '2026-10-01', max_score: 50, scores: [{ student_id: 's1', score: 45 }, { student_id: 's2', score: null }, { student_id: 's3', score: 0 }] };
    const out = summarizeByStudent(collectScores([grade({ test_name: 'מבחן א' })], [exam]), range);
    expect(out.s1.count).toBe(1);
    expect(out.s2).toBeUndefined();
    expect(out.s3.overall).toBe(0);
  });
});

it('formats averages with at most one decimal', () => {
  expect([90, 91.25, 88.04].map(formatAverage)).toEqual(['90', '91.3', '88']);
});
