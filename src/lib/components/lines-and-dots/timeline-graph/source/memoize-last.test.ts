import { describe, expect, it, vi } from 'vitest';

import { memoizeLast } from './memoize-last';

describe('memoizeLast', () => {
  it('returns the previous result when every argument is identical', () => {
    const compute = vi.fn((items: number[], multiplier: number) =>
      items.map((item) => item * multiplier),
    );
    const memoized = memoizeLast(compute);
    const items = [1, 2];

    const first = memoized(items, 2);
    const second = memoized(items, 2);

    expect(second).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('recomputes when any argument changes identity', () => {
    const compute = vi.fn((items: number[], multiplier: number) =>
      items.map((item) => item * multiplier),
    );
    const memoized = memoizeLast(compute);
    const items = [1, 2];

    const first = memoized(items, 2);

    expect(memoized([1, 2], 2)).not.toBe(first);
    expect(memoized(items, 3)).toEqual([3, 6]);
    expect(compute).toHaveBeenCalledTimes(3);
  });

  it('only remembers the most recent call', () => {
    const compute = vi.fn((value: string) => ({ value }));
    const memoized = memoizeLast(compute);

    memoized('a');
    memoized('b');
    memoized('a');

    expect(compute).toHaveBeenCalledTimes(3);
  });

  it('caches an undefined result', () => {
    const compute = vi.fn((_value: number): undefined => undefined);
    const memoized = memoizeLast(compute);

    memoized(1);
    memoized(1);

    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('treats a different number of arguments as a different call', () => {
    const compute = vi.fn((...values: number[]) => values.length);
    const memoized = memoizeLast(compute);

    memoized(1);
    memoized(1, 2);

    expect(compute).toHaveBeenCalledTimes(2);
  });
});
