import { expect, it } from 'vitest';
import { applyPlanOp } from './weeklyPlanOps';

const days = [{ day_key: 'sun', note: 'x', items: [{ id: 'a', hour: 8 }, { id: 'b', hour: 9 }] }];

it('adds, moves and removes one lesson, and is safe to apply twice', () => {
  const ops = [
    { type: 'add', day: 'mon', item: { id: 'c', hour: 10 } },
    { type: 'move', id: 'a', day: 'mon', hour: 11 },
    { type: 'remove', id: 'b' },
  ];
  const expected = [{ day_key: 'sun', note: 'x', items: [] }, { day_key: 'mon', items: [{ id: 'c', hour: 10 }, { id: 'a', hour: 11 }] }];
  expect(ops.reduce(applyPlanOp, days)).toEqual(expected);
  const twice = ops.flatMap((op) => [op, op]).reduce(applyPlanOp, days);
  expect(twice).toEqual(expected);
});

it('handles an empty week and a lesson that is already gone', () => {
  expect(applyPlanOp(undefined, { type: 'add', day: 'sun', item: { id: 'a' } })).toEqual([{ day_key: 'sun', items: [{ id: 'a' }] }]);
  expect(applyPlanOp(days, { type: 'move', id: 'zz', day: 'mon', hour: 8 })).toEqual(days);
});
