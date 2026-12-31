import { beforeEach, expect, it, vi } from 'vitest';
import { enqueueWrite, flushQueue, queueLength } from './offlineQueue';

beforeEach(() => localStorage.clear());
const later = () => new Promise((r) => { setTimeout(r, 5); });

it('sends each write once when several listeners flush together', async () => {
  const reward = vi.fn(later);
  enqueueWrite('reward', { points: 1 });
  enqueueWrite('reward', { points: 2 });
  const results = await Promise.all([flushQueue({ reward }), flushQueue({ reward }), flushQueue({ reward })]);
  expect(reward).toHaveBeenCalledTimes(2);
  expect(results.reduce((n, r) => n + r.sent, 0)).toBe(2);
  expect(queueLength()).toBe(0);
});

it('also sends a write added during the flush', async () => {
  const seen = [];
  enqueueWrite('reward', { n: 1 });
  const run = flushQueue({ reward: async (p) => { seen.push(p.n); await later(); } });
  enqueueWrite('reward', { n: 2 });
  await run;
  expect(seen).toEqual([1, 2]);
});

it('keeps failed and unsupported writes, and can run again', async () => {
  enqueueWrite('unknown', {});
  enqueueWrite('reward', {});
  expect(await flushQueue({ reward: async () => { throw new Error('Network Error'); } })).toEqual({ sent: 0, failed: 1 });
  expect(queueLength()).toBe(2);
  expect(await flushQueue({ reward: async () => {} })).toEqual({ sent: 1, failed: 0 });
  expect(queueLength()).toBe(1);
});
