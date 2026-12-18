import type { DownloadEventHistorySetting } from '$lib/stores/events';
import {
  downloadBlob,
  eventsFileContent,
  fetchEventsForExport,
} from '$lib/utilities/export-history';

const MIN_FILE_NUMBER_WIDTH = 2;

export const zippedRunFileName = (
  index: number,
  runCount: number,
  runId: string,
): string => {
  const width = Math.max(MIN_FILE_NUMBER_WIDTH, String(runCount).length);
  return `${String(index + 1).padStart(width, '0')}-${runId}.json`;
};

export class RunExportError extends Error {
  readonly runId: string;

  constructor(runId: string, cause: unknown) {
    super(`Could not download the event history of run ${runId}`, { cause });
    this.name = 'RunExportError';
    this.runId = runId;
  }
}

const startZip = async () => {
  const { ZipDeflate, strToU8, Zip } = await import('fflate');
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let zip: InstanceType<typeof Zip>;
  const zipped = new Promise<Blob>((resolve, reject) => {
    zip = new Zip((error, chunk, isFinal) => {
      if (error) {
        reject(error);
        return;
      }
      chunks.push(chunk as Uint8Array<ArrayBuffer>);
      if (isFinal) {
        resolve(new Blob(chunks, { type: 'application/zip' }));
      }
    });
  });
  // Nothing awaits `zipped` when a run fails and the zip is cancelled.
  zipped.catch(() => {});

  return {
    addFile: (fileName: string, content: string) => {
      const file = new ZipDeflate(fileName);
      zip.add(file);
      file.push(strToU8(content), true);
    },
    finish: () => {
      zip.end();
      return zipped;
    },
    cancel: () => zip.terminate(),
  };
};

export const exportRuns = async ({
  namespace,
  workflowId,
  runIds,
  decodeSetting,
  onProgress,
}: {
  namespace: string;
  workflowId: string;
  runIds: string[];
  decodeSetting: DownloadEventHistorySetting;
  onProgress?: (runNumber: number, runCount: number) => void;
}): Promise<void> => {
  const fetchRunFileContent = async (runId: string) => {
    try {
      const events = await fetchEventsForExport({
        namespace,
        workflowId,
        runId,
        decodeSetting,
      });
      return eventsFileContent(events);
    } catch (error) {
      throw new RunExportError(runId, error);
    }
  };

  if (runIds.length === 1) {
    onProgress?.(1, 1);
    const content = await fetchRunFileContent(runIds[0]);
    downloadBlob(
      new Blob([content], { type: 'text/plain' }),
      `${runIds[0]}/events.json`,
    );
    return;
  }

  const zip = await startZip();
  try {
    for (const [index, runId] of runIds.entries()) {
      onProgress?.(index + 1, runIds.length);
      zip.addFile(
        zippedRunFileName(index, runIds.length, runId),
        await fetchRunFileContent(runId),
      );
    }
  } catch (error) {
    zip.cancel();
    throw error;
  }

  downloadBlob(await zip.finish(), `${workflowId}.zip`);
};
