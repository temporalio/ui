import { translate } from '$lib/i18n/translate';

import type { RunRange } from '../run-range';

const shortRunId = (runId: string): string => runId.slice(0, 8);

export const runRangeDescription = (
  { oldestRunId, newestRunId }: RunRange,
  live: boolean,
): string => {
  if (oldestRunId === newestRunId) {
    return translate(
      live ? 'workflows.selected-run-live' : 'workflows.selected-run',
      { runId: shortRunId(newestRunId) },
    );
  }
  return translate(
    live ? 'workflows.selected-runs-live' : 'workflows.selected-runs',
    {
      oldestRunId: shortRunId(oldestRunId),
      newestRunId: shortRunId(newestRunId),
    },
  );
};

export const runRangeAnnouncement = ({
  oldestRunId,
  newestRunId,
}: RunRange): string =>
  oldestRunId === newestRunId
    ? translate('workflows.announce-showing-run', {
        runId: shortRunId(newestRunId),
      })
    : translate('workflows.announce-showing-runs', {
        oldestRunId: shortRunId(oldestRunId),
        newestRunId: shortRunId(newestRunId),
      });
