import { describe, expect, it } from 'vitest';
import { bellStatus, countStatuses, dayInfo, formatMinutes, nextStatus } from './todayScreen';

describe('nextStatus', () => {
  it('starts at present and cycles', () => {
    expect([undefined, 'present', 'absent', 'late'].map(nextStatus)).toEqual(['present', 'absent', 'late', 'present']);
  });
});

describe('countStatuses', () => {
  it('counts unmarked students separately', () => {
    const map = { a: 'present', b: 'late' };
    expect(countStatuses([{ id: 'a' }, { id: 'b' }, { id: 'c' }], (id) => map[id])).toEqual({ present: 1, absent: 0, late: 1, unmarked: 1 });
  });
});

describe('bellStatus', () => {
  const thu = (h, m) => new Date(2026, 11, 31, h, m); // יום חמישי
  const bells = [
    { name: 'סיום', time: '14:00', days: [4], is_active: true },
    { name: 'שיעור', time: '8:00', days: [4], is_active: true },
    { name: 'כבוי', time: '09:00', days: [4], is_active: false },
    { name: 'שישי', time: '09:10', days: [5], is_active: true },
  ];
  it('finds the last and next active bell of today', () => {
    const r = bellStatus(bells, thu(8, 30));
    expect([r.last.name, r.next.name, r.minutesToNext]).toEqual(['שיעור', 'סיום', 330]);
  });
  it('handles after the last bell and days without bells', () => {
    expect(bellStatus(bells, thu(15, 0))).toMatchObject({ next: null, minutesToNext: null, hasBells: true });
    expect(bellStatus([], thu(8, 0))).toMatchObject({ last: null, next: null, hasBells: false });
  });
});

it('formatMinutes', () => {
  expect([1, 5, 60, 125, 180].map(formatMinutes)).toEqual(['דקה', '5 דק׳', 'שעה', 'שעתיים ו־5 דק׳', '3 שעות']);
});

describe('dayInfo', () => {
  it('gives Hebrew date and parasha', () => {
    const d = dayInfo(new Date(2026, 11, 31, 10));
    expect(d.weekday).toBe('יום חמישי');
    expect(d.hebrewDate).toBe('כ״א טבת תשפ״ז');
    expect(d.parasha).toBe('שמות');
    expect(d.holidays).toEqual([]);
  });
  it('lists holidays', () => {
    expect(dayInfo(new Date(2026, 11, 20, 10)).holidays.join()).toContain('עשרה בטבת');
  });
});
