import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchRawEvents } from '$lib/services/events-service';

import { fetchEventsForExport } from './export-history';

vi.mock('$lib/services/events-service', () => ({
  fetchRawEvents: vi.fn(),
}));

const exportParameters = {
  namespace: 'default',
  workflowId: 'workflow',
  runId: 'run-a',
  decodeSetting: 'encoded',
} as const;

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
