import { fetchRawEvents } from '$lib/services/events-service';
import type { DownloadEventHistorySetting } from '$lib/stores/events';
import type { HistoryEvent } from '$lib/types/events';

import {
  decodeEventAttributesForExport,
  parsePayloadAttributes,
  type PotentiallyDecodable,
} from './decode-payload';
import { stringifyWithBigInt } from './parse-with-big-int';

const decodePayloads = async (
  event: HistoryEvent,
  decodeSetting: DownloadEventHistorySetting,
) => {
  try {
    const convertedAttributes = await decodeEventAttributesForExport(
      event,
      decodeSetting,
    );

    return parsePayloadAttributes(
      convertedAttributes as PotentiallyDecodable,
      false,
    );
  } catch {
    return event;
  }
};

type DecodedHistoryEvent = Awaited<ReturnType<typeof decodePayloads>>;

export type ExportRunParameters = {
  namespace: string;
  workflowId: string;
  runId: string;
  decodeSetting: DownloadEventHistorySetting;
};

export const fetchEventsForExport = async ({
  namespace,
  workflowId,
  runId,
  decodeSetting,
}: ExportRunParameters): Promise<DecodedHistoryEvent[]> => {
  const rawEvents = await fetchRawEvents({
    namespace,
    workflowId,
    runId,
    sort: 'ascending',
  });

  if (decodeSetting === 'encoded') {
    return rawEvents;
  }

  const decodedEvents: DecodedHistoryEvent[] = [];
  for (const event of rawEvents) {
    decodedEvents.push(await decodePayloads(event, decodeSetting));
  }
  return decodedEvents;
};

export const eventsFileContent = (events: DecodedHistoryEvent[]): string =>
  stringifyWithBigInt({ events }, undefined, 2);

export const downloadBlob = (file: Blob, fileName: string) => {
  const a = document.createElement('a');
  const url = URL.createObjectURL(file);
  a.href = url;
  a.download = fileName;
  a.click();
  // Some browsers start the download after click() returns, so revoking the URL right away can cancel it.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
