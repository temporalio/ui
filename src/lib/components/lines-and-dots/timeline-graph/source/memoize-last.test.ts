import { describe, expect, it, vi } from 'vitest';

import { memoizeLast } from './memoize-last';

describe('memoizeLast', () => {
  it.each([
    ['an array', (items: number[]) => items.map((item) => item * 2)],
    ['undefined', (_items: number[]): undefined => undefined],
  ])(
    'returns the previous result for identical arguments (%s)',
    (_, computeResult) => {
      const compute = vi.fn(computeResult);
      const memoized = memoizeLast(compute);
      const items = [1, 2];

      const first = memoized(items);

      expect(memoized(items)).toBe(first);
      expect(compute).toHaveBeenCalledTimes(1);
    },
  );

  const items = [1, 2];

  it.each<[string, unknown[]]>([
    ['a new array with the same contents', [[1, 2], 2]],
    ['a different value', [items, 3]],
    ['a different number of arguments', [items]],
  ])('recomputes for %s', (_, nextArgs) => {
    const compute = vi.fn((...args: unknown[]) => args);
    const memoized = memoizeLast(compute);

    memoized(items, 2);
    memoized(...nextArgs);

    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('only remembers the most recent call', () => {
    const compute = vi.fn((value: string) => ({ value }));
    const memoized = memoizeLast(compute);

    memoized('a');
    memoized('b');
    memoized('a');

    expect(compute).toHaveBeenCalledTimes(3);
  });
});
