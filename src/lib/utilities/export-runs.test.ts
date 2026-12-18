// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchRawEvents } from '$lib/services/events-service';
import type { HistoryEvent } from '$lib/types/events';
import { decodeEventAttributesForExport } from '$lib/utilities/decode-payload';
import { downloadBlob, eventsFileContent } from '$lib/utilities/export-history';

import { exportRuns, RunExportError } from './export-runs';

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

const runIdsOf = (runCount: number) =>
  Array.from({ length: runCount }, (_, index) => `run-${index + 1}`);

const exportRange = (overrides: Partial<Parameters<typeof exportRuns>[0]>) =>
  exportRuns({
    namespace: 'default',
    workflowId: 'chain-workflow',
    runIds: ['run-a', 'run-b', 'run-c'],
    decodeSetting: 'encoded',
    ...overrides,
  });

describe('exportRuns', () => {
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
  });

  it.each([
    {
      runCount: 3,
      firstFileName: '01-run-1.json',
      lastFileName: '03-run-3.json',
    },
    {
      runCount: 100,
      firstFileName: '001-run-1.json',
      lastFileName: '100-run-100.json',
    },
  ])(
    'pads zipped file numbers to fit $runCount Runs',
    async ({ runCount, firstFileName, lastFileName }) => {
      mockHistories();

      await exportRange({ runIds: runIdsOf(runCount) });

      const fileNames = Object.keys((await downloadedZip()).files);
      expect(fileNames[0]).toBe(firstFileName);
      expect(fileNames.at(-1)).toBe(lastFileName);
    },
  );

  it('applies the decode setting to every Run', async () => {
    mockHistories();
    vi.mocked(decodeEventAttributesForExport).mockImplementation(
      async (event, decodeSetting) => ({ ...event, decodeSetting }),
    );

    await exportRange({ decodeSetting: 'readable' });

    const { files } = await downloadedZip();
    for (const content of Object.values(files)) {
      expect(JSON.parse(content).events[0].decodeSetting).toBe('readable');
    }
  });

  it.each([
    { runIds: ['run-a'], expectedProgress: [[1, 1]] },
    {
      runIds: ['run-a', 'run-b', 'run-c'],
      expectedProgress: [
        [1, 3],
        [2, 3],
        [3, 3],
      ],
    },
  ])(
    'reports progress for each Run of $runIds.length',
    async ({ runIds, expectedProgress }) => {
      mockHistories();
      const onProgress = vi.fn();

      await exportRange({ runIds, onProgress });

      expect(onProgress.mock.calls).toEqual(expectedProgress);
    },
  );

  it('downloads a single Run as events.json', async () => {
    mockHistories();

    await exportRange({ runIds: ['run-a'] });

    expect(downloadBlob).toHaveBeenCalledTimes(1);
    const [blob, fileName] = vi.mocked(downloadBlob).mock.calls[0];
    expect(fileName).toBe('run-a/events.json');
    expect(await blob.text()).toBe(eventsFileContent(eventsOf('run-a')));
  });

  it.each([
    { runIds: ['run-a', 'run-b', 'run-c'], failingRunId: 'run-b' },
    { runIds: ['run-a'], failingRunId: 'run-a' },
  ])(
    'rejects with $failingRunId and downloads nothing when it fails out of $runIds.length',
    async ({ runIds, failingRunId }) => {
      mockHistories(failingRunId);

      const result = exportRange({ runIds });

      await expect(result).rejects.toBeInstanceOf(RunExportError);
      await expect(result).rejects.toMatchObject({ runId: failingRunId });
      expect(downloadBlob).not.toHaveBeenCalled();
    },
  );
});
