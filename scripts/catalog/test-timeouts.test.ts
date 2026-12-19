import { describe, expect, it } from 'vitest';

import {
  catalogProcessBudgetMs,
  catalogProcessTimeoutMs,
} from './test-timeouts';

describe('catalog process test timeouts', () => {
  it('gives each process at least 10 seconds', () => {
    expect(catalogProcessBudgetMs).toBeGreaterThanOrEqual(10_000);
  });

  it('scales the timeout with the number of processes', () => {
    expect(catalogProcessTimeoutMs(1)).toBe(catalogProcessBudgetMs);
    expect(catalogProcessTimeoutMs(3)).toBe(45_000);
  });
});
