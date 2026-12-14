import type { I18nKey } from '$lib/i18n';
import { type IconComponent, IconLink } from '$lib/io/icon';
import { fromScreamingEnum } from '$lib/utilities/screaming-enums';

import { readResetBaseRunId } from '../chain-context.svelte';
import type { ChainRun } from '../types';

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

const INITIATOR_TRANSITIONS: Readonly<Record<string, Transition>> = {
  Workflow: 'continuedAsNew',
  Retry: 'retry',
  CronSchedule: 'cron',
};

export const transitionOf = (
  run: Pick<ChainRun, 'runId' | 'startedEvent'>,
): Transition | null => {
  if (readResetBaseRunId(run)) {
    return 'reset';
  }
  const attributes = run.startedEvent.workflowExecutionStartedEventAttributes;
  if (!attributes?.continuedExecutionRunId) {
    return null;
  }
  const initiator = attributes.initiator as unknown;
  if (typeof initiator !== 'string') {
    return 'continuedAsNew';
  }
  const initiatorName = fromScreamingEnum(initiator, 'ContinueAsNewInitiator');
  return INITIATOR_TRANSITIONS[initiatorName] ?? 'continuedAsNew';
};
