import { expect, it } from 'vitest';
import { availableOrders, orderStudents, splitNames } from './studentOrder';

// שמות בדויים, בשני סדרי הכתיבה: "פרטי משפחה" ו"משפחה פרטי".
const make = (list) => list.map(([name, father, birth_date], i) => ({
  id: `s${i + 1}`, name, custom_fields: { "מס'": String(i + 1), 'שם האב': father, birth_date },
}));
const klass = make([
  ['יוסף אלמוג', 'ראובן', '3.2.16'],
  ['נתן בן דרור', 'גד', '2016-01-05'],
  ['גולן שמעון', '----', '----'],
  ['דרורי אשר חי', 'אשר', '1.12.15'],
  ['לוי יצחק זמיר', 'בנימין', '7.7.2016'],
  ['כרמי זבולון', 'דן', '9.9.16'],
  ['אהרן לביא', 'חנוך', '8.8.16'],
]);
const labels = (by, desc = false, list = klass) => orderStudents(list, { by, desc }).map((r) => r.label);

it('finds the family name whichever way the name was written', () => {
  const names = splitNames(klass);
  expect(klass.map((s) => names.get(s.id).family)).toEqual(['אלמוג', 'בן דרור', 'גולן', 'דרורי', 'זמיר', 'כרמי', 'לביא']);
  expect(names.get('s4').given).toBe('אשר חי');
});

it('orders by first name, family and list number, and reverses', () => {
  expect(labels('first')).toEqual(['אהרן לביא', 'אשר חי דרורי', 'זבולון כרמי', 'יוסף אלמוג', 'לוי יצחק זמיר', 'נתן בן דרור', 'שמעון גולן']);
  expect(labels('family')[2]).toBe('גולן שמעון');
  expect(labels('family', true)).toEqual([...labels('family')].reverse());
  expect(labels('number')).toEqual(labels('family'));
});

it('keeps students without the value last in both directions', () => {
  expect(labels('father')[0]).toBe('דרורי אשר חי'.split(' ').slice(1).concat('דרורי').join(' '));
  expect(labels('father').at(-1)).toBe('שמעון גולן');
  expect(labels('father', true).at(-1)).toBe('שמעון גולן');
  expect(labels('age')[0]).toBe('אשר חי דרורי');
  expect(labels('age', true).at(-1)).toBe('שמעון גולן');
});

it('falls back to the last word without useful list numbers', () => {
  const plain = [{ id: 'a', name: 'נתן אלון' }, { id: 'b', name: 'גד שקד' }, { id: 'c', name: 'משה' }];
  expect(labels('family', false, plain)).toEqual(['אלון נתן', 'משה', 'שקד גד']);
  expect(availableOrders(plain).map((o) => o.key)).toEqual(['first', 'family']);
  const shuffled = make([['א ש', ''], ['ב ר', ''], ['ג ק', ''], ['ד צ', ''], ['ה פ', ''], ['ו ע', '']].map(([n]) => [`${n[0]}דם ${n[2]}לום`, '', '']));
  expect(splitNames(shuffled.slice().reverse()).get('s1').family).toBeDefined();
});
