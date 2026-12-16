import { error } from '@sveltejs/kit';

import type { PageLoad } from './$types';

import { fetchRawHistory, RawHistoryError } from '$lib/services/events-service';

// The raw history endpoint needs the caller's credentials, which a plain
// link to the API does not send. Fetch it with them and render it on this
// page, so the tab keeps this URL for reloading and sharing.
export const load: PageLoad = async function ({ parent, params, fetch }) {
  await parent();

  const { namespace, workflow, run } = params;

  let history: Blob;
  try {
    history = await fetchRawHistory(
      { namespace, workflowId: workflow, runId: run },
      fetch,
    );
  } catch (e) {
    if (e instanceof RawHistoryError) error(e.status, e.message);
    throw e;
  }

  return { history: await history.text() };
};
