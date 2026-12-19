import { describe, expect, it } from 'vitest';

import { runRangeAnnouncement, runRangeDescription } from './run-range-labels';

const range = (oldestRunId: string, newestRunId: string) => ({
  oldestRunId,
  newestRunId,
});

describe('runRangeDescription', () => {
  it.each([
    {
      range: range('run-0123456789', 'run-0123456789'),
      isLive: false,
      expected: 'Selected run run-0123',
    },
    {
      range: range('run-01', 'run-03'),
      isLive: false,
      expected: 'Selected runs run-01 to run-03',
    },
    {
      range: range('run-03', 'run-03'),
      isLive: true,
      expected: 'Selected run run-03, live',
    },
    {
      range: range('run-01', 'run-03'),
      isLive: true,
      expected: 'Selected runs run-01 to run-03, live',
    },
  ])(
    'describes $range.oldestRunId to $range.newestRunId (live: $isLive) as "$expected"',
    ({ range, isLive, expected }) => {
      expect(runRangeDescription(range, { isLive })).toBe(expected);
    },
  );
});

describe('runRangeAnnouncement', () => {
  it('announces a range of one', () => {
    expect(
      runRangeAnnouncement(range('run-0123456789', 'run-0123456789')),
    ).toBe('Showing run run-0123');
  });

  it('announces both ends of a larger range', () => {
    expect(runRangeAnnouncement(range('run-01', 'run-03'))).toBe(
      'Showing runs run-01 to run-03',
    );
  });
});
