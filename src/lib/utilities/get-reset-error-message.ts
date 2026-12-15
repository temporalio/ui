import { translate } from '$lib/i18n/translate';

import { isNetworkError } from './is-network-error';

const eventNotAtBoundaryServerMessage = 'must be at the boundary';

export const getResetErrorMessage = (error: unknown): string => {
  if (!isNetworkError(error) || !error.message) {
    return translate('common.unknown-error');
  }
  if (error.message.includes(eventNotAtBoundaryServerMessage)) {
    return translate('workflows.reset-event-not-at-boundary');
  }
  return error.message;
};
