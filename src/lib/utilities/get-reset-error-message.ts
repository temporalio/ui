import { translate } from '$lib/i18n/translate';
import { isNetworkError } from '$lib/utilities/is-network-error';

export function getResetErrorMessage(error: unknown): string {
  if (!isNetworkError(error) || !error.message) {
    return translate('common.unknown-error');
  }
  if (error.message.includes('must be at the boundary')) {
    return translate('workflows.reset-event-not-at-boundary');
  }
  if (error.message.includes('Can only reset workflow to event ID in range')) {
    return translate('workflows.reset-event-out-of-range');
  }
  return error.message;
}
