// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchRawEvents } from '$lib/services/events-service';
import type { HistoryEvent } from '$lib/types/events';
import { decodeEventAttributesForExport } from '$lib/utilities/decode-payload';
import { downloadBlob, eventsFileContent } from '$lib/utilities/export-history';

import {
  exportRunRange,
  RunRangeExportError,
  runRangeFileName,
} from './export-run-range';

vi.mock('$lib/services/events-service', () => ({
  fetchRawEvents: vi.fn(),
}));

vi.mock('$lib/utilities/decode-payload', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  decodeEventAttributesForExport: vi.fn(),
}));

vi.mock('$lib/utilities/export-history', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadBlob: vi.fn(),
}));

const eventsOf = (runId: string): HistoryEvent[] =>
  [{ eventId: '1', runId }] as unknown as HistoryEvent[];

const mockHistories = (failingRunId?: string) => {
  vi.mocked(fetchRawEvents).mockImplementation(async ({ runId }) => {
    if (runId === failingRunId) {
      throw new Error('unavailable');
    }
    return eventsOf(runId);
  });
};

const downloadedZip = async () => {
  expect(downloadBlob).toHaveBeenCalledTimes(1);
  const [blob, fileName] = vi.mocked(downloadBlob).mock.calls[0];
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  return {
    fileName,
    files: Object.fromEntries(
      Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]),
    ),
  };
};

const runIds = ['run-a', 'run-b', 'run-c'];

const exportRange = (
  overrides: Partial<Parameters<typeof exportRunRange>[0]>,
) =>
  exportRunRange({
    namespace: 'default',
    workflowId: 'chain-workflow',
    runIds,
    decodeSetting: 'encoded',
    ...overrides,
  });

describe('runRangeFileName', () => {
  it('pads the Run number to at least 2 digits', () => {
    expect(runRangeFileName(0, 3, 'run-a')).toBe('01-run-a.json');
    expect(runRangeFileName(9, 12, 'run-j')).toBe('10-run-j.json');
  });

  it('pads to the width of the Run count past 99 Runs', () => {
    expect(runRangeFileName(0, 100, 'run-a')).toBe('001-run-a.json');
    expect(runRangeFileName(99, 100, 'run-z')).toBe('100-run-z.json');
  });
});

describe('exportRunRange', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('downloads one zip with one events file per Run, oldest first', async () => {
    mockHistories();

    await exportRange({});

    const { fileName, files } = await downloadedZip();
    expect(fileName).toBe('chain-workflow.zip');
    expect(Object.keys(files)).toEqual([
      '01-run-a.json',
      '02-run-b.json',
      '03-run-c.json',
    ]);
    expect(files['02-run-b.json']).toBe(eventsFileContent(eventsOf('run-b')));
    expect(
      vi.mocked(fetchRawEvents).mock.calls.map(([{ runId }]) => runId),
    ).toEqual(runIds);
  });

  it('applies the decode setting to every Run', async () => {
    mockHistories();
    vi.mocked(decodeEventAttributesForExport).mockImplementation(
      async (event) => ({ ...event, decoded: true }),
    );

    await exportRange({ decodeSetting: 'readable' });

    expect(decodeEventAttributesForExport).toHaveBeenCalledTimes(3);
    for (const [, decodeSetting] of vi.mocked(decodeEventAttributesForExport)
      .mock.calls) {
      expect(decodeSetting).toBe('readable');
    }
    const { files } = await downloadedZip();
    for (const content of Object.values(files)) {
      expect(JSON.parse(content).events[0].decoded).toBe(true);
    }
  });

  it('reports progress before fetching each Run', async () => {
    mockHistories();
    const onProgress = vi.fn();

    await exportRange({ onProgress });

    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it('downloads nothing when any Run fails', async () => {
    mockHistories('run-b');

    const result = exportRange({});

    await expect(result).rejects.toBeInstanceOf(RunRangeExportError);
    await expect(result).rejects.toMatchObject({ runId: 'run-b' });
    expect(fetchRawEvents).toHaveBeenCalledTimes(2);
    expect(downloadBlob).not.toHaveBeenCalled();
  });

  it('fetches each Run without the global error notification', async () => {
    mockHistories();

    await exportRange({});

    for (const [parameters] of vi.mocked(fetchRawEvents).mock.calls) {
      expect(parameters.notifyOnError).toBe(false);
    }
  });

  it('stops without downloading once aborted', async () => {
    mockHistories();
    const abortController = new AbortController();

    const result = exportRange({
      signal: abortController.signal,
      onProgress: (runNumber) => {
        if (runNumber === 2) {
          abortController.abort();
        }
      },
    });

    await expect(result).rejects.toThrow();
    expect(downloadBlob).not.toHaveBeenCalled();
  });
});
