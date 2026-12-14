import { describe, expect, it } from 'vitest';

import { runRangeAnnouncement, runRangeDescription } from './run-range-labels';

const range = (oldestRunId: string, newestRunId: string) => ({
  oldestRunId,
  newestRunId,
});

describe('runRangeDescription', () => {
  it('names a range of one by its short Run ID', () => {
    expect(
      runRangeDescription(range('run-0123456789', 'run-0123456789'), false),
    ).toBe('Selected run run-0123');
  });

  it('names both ends of a larger range', () => {
    expect(runRangeDescription(range('run-01', 'run-03'), false)).toBe(
      'Selected runs run-01 to run-03',
    );
  });

  it('adds live in Live mode', () => {
    expect(runRangeDescription(range('run-03', 'run-03'), true)).toBe(
      'Selected run run-03, live',
    );
    expect(runRangeDescription(range('run-01', 'run-03'), true)).toBe(
      'Selected runs run-01 to run-03, live',
    );
  });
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
