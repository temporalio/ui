import { translate } from '$lib/i18n/translate';
import { shortRunId } from '$lib/utilities/short-run-id';

import type { RunRange } from '../run-range';

export const runRangeDescription = (
  { oldestRunId, newestRunId }: RunRange,
  { isLive }: { isLive: boolean },
): string => {
  if (oldestRunId === newestRunId) {
    return translate(
      isLive ? 'workflows.selected-run-live' : 'workflows.selected-run',
      { runId: shortRunId(newestRunId) },
    );
  }
  return translate(
    isLive ? 'workflows.selected-runs-live' : 'workflows.selected-runs',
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
