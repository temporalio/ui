import { translate } from '$lib/i18n/translate';
import { isNetworkError } from '$lib/utilities/is-network-error';

export const getResetErrorMessage = (err: unknown): string => {
  if (!isNetworkError(err) || !err.message) {
    return translate('common.unknown-error');
  }
  if (err.message.includes('must be at the boundary')) {
    return translate('workflows.reset-event-not-at-boundary');
  }
  if (err.message.includes('Can only reset workflow to event ID in range')) {
    return translate('workflows.reset-event-no-pending-task');
  }
  return err.message;
};
