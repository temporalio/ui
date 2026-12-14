import type { I18nKey } from '$lib/i18n';
import { type IconComponent, IconLink } from '$lib/io/icon';

export type Transition = 'continuedAsNew' | 'retry' | 'cron' | 'reset';

export const TRANSITION_ICONS: Readonly<Record<Transition, IconComponent>> = {
  continuedAsNew: IconLink,
  retry: IconLink,
  cron: IconLink,
  reset: IconLink,
};

export const TRANSITION_LABELS: Readonly<Record<Transition, I18nKey>> = {
  continuedAsNew: 'workflows.transition-continued-as-new',
  retry: 'workflows.transition-retry',
  cron: 'workflows.transition-cron',
  reset: 'workflows.transition-reset',
};

export const shortRunId = (runId: string): string => runId.slice(0, 8);
