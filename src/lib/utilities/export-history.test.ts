import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchRawEvents } from '$lib/services/events-service';
import type { HistoryEvent } from '$lib/types/events';

import { exportHistory, fetchEventsForExport } from './export-history';
import { handleError } from './handle-error';

const fflateLoaded = vi.hoisted(() => vi.fn());

vi.mock('fflate', async (importOriginal) => {
  fflateLoaded();
  return importOriginal();
});

vi.mock('$lib/services/events-service', () => ({
  fetchRawEvents: vi.fn(),
}));

vi.mock('./handle-error', () => ({
  handleError: vi.fn(),
}));

const exportParameters = {
  namespace: 'default',
  workflowId: 'workflow',
  runId: 'run-a',
  decodeSetting: 'encoded',
} as const;

const events = [{ eventId: '1' }] as unknown as HistoryEvent[];

describe('fetchEventsForExport', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('throws when the history request fails', async () => {
    vi.mocked(fetchRawEvents).mockRejectedValue(new Error('unavailable'));

    await expect(fetchEventsForExport(exportParameters)).rejects.toThrow(
      'unavailable',
    );
    expect(fetchRawEvents).toHaveBeenCalledWith(
      expect.objectContaining({ notifyOnError: false, sort: 'ascending' }),
    );
  });
});

describe('exportHistory', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('downloads events.json without loading fflate', async () => {
    vi.mocked(fetchRawEvents).mockResolvedValue(events);
    URL.createObjectURL = vi.fn(() => 'blob:events');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    await exportHistory(exportParameters);

    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'run-a/events.json',
    );
    expect(fflateLoaded).not.toHaveBeenCalled();
  });

  it('reports a failure and downloads nothing', async () => {
    const failure = new Error('unavailable');
    vi.mocked(fetchRawEvents).mockRejectedValue(failure);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click');

    await exportHistory(exportParameters);

    expect(handleError).toHaveBeenCalledWith(failure);
    expect(click).not.toHaveBeenCalled();
  });
});
