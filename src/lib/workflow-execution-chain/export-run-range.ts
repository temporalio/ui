import type { DownloadEventHistorySetting } from '$lib/stores/events';
import {
  downloadBlob,
  eventsFileContent,
  fetchEventsForExport,
} from '$lib/utilities/export-history';

const MIN_FILE_NUMBER_WIDTH = 2;

export const runRangeFileName = (
  index: number,
  runCount: number,
  runId: string,
): string => {
  const width = Math.max(MIN_FILE_NUMBER_WIDTH, String(runCount).length);
  return `${String(index + 1).padStart(width, '0')}-${runId}.json`;
};

export class RunRangeExportError extends Error {
  readonly runId: string;

  constructor(runId: string, cause: unknown) {
    super(`Could not download the event history of run ${runId}`, { cause });
    this.name = 'RunRangeExportError';
    this.runId = runId;
  }
}

export const exportRunRange = async ({
  namespace,
  workflowId,
  runIds,
  decodeSetting,
  onProgress,
  signal,
}: {
  namespace: string;
  workflowId: string;
  runIds: string[];
  decodeSetting: DownloadEventHistorySetting;
  onProgress?: (runNumber: number, runCount: number) => void;
  signal?: AbortSignal;
}): Promise<void> => {
  const fileContents: string[] = [];

  for (const [index, runId] of runIds.entries()) {
    signal?.throwIfAborted();
    onProgress?.(index + 1, runIds.length);
    try {
      const events = await fetchEventsForExport({
        namespace,
        workflowId,
        runId,
        decodeSetting,
      });
      fileContents.push(eventsFileContent(events));
    } catch (error) {
      throw new RunRangeExportError(runId, error);
    }
  }

  signal?.throwIfAborted();

  const { strToU8, zipSync } = await import('fflate');
  const files = Object.fromEntries(
    runIds.map((runId, index) => [
      runRangeFileName(index, runIds.length, runId),
      strToU8(fileContents[index]),
    ]),
  );

  signal?.throwIfAborted();

  downloadBlob(
    new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], {
      type: 'application/zip',
    }),
    `${workflowId}.zip`,
  );
};
