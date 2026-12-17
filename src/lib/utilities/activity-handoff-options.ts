import z from 'zod/v3';

import { translate } from '$lib/i18n/translate';
import type { ActivityHandoffOptions } from '$lib/types/activity-execution';
import { durationStringToMilliseconds } from '$lib/utilities/format-time';

const handoffTimeoutFields = [
  'startToHandoffTimeout',
  'handoffToCloseTimeout',
  'heartbeatTimeout',
] as const;

const retryIntervalFields = ['initialInterval', 'maximumInterval'] as const;
const retryFields = [
  ...retryIntervalFields,
  'backoffCoefficient',
  'maximumAttempts',
] as const;

export const handoffOptionsFormSchema = z.object({
  startToHandoffTimeout: z.string(),
  handoffToCloseTimeout: z.string(),
  heartbeatTimeout: z.string(),
  initialInterval: z.string(),
  maximumInterval: z.string(),
  backoffCoefficient: z.string(),
  maximumAttempts: z.string(),
});

export type HandoffOptionsForm = z.infer<typeof handoffOptionsFormSchema>;

export const initialHandoffOptions = (
  options: ActivityHandoffOptions | null | undefined,
): HandoffOptionsForm => ({
  startToHandoffTimeout: options?.startToHandoffTimeout ?? '',
  handoffToCloseTimeout: options?.handoffToCloseTimeout ?? '',
  heartbeatTimeout: options?.heartbeatTimeout ?? '',
  initialInterval: options?.retryPolicy
    ? (options.retryPolicy.initialInterval ?? '')
    : '1s',
  maximumInterval: options?.retryPolicy?.maximumInterval ?? '',
  backoffCoefficient: String(options?.retryPolicy?.backoffCoefficient ?? 2),
  maximumAttempts: String(options?.retryPolicy?.maximumAttempts ?? 0),
});

export const withHandoffRetryNumberDefaults = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
  original: ActivityHandoffOptions | null | undefined,
): HandoffOptionsForm =>
  original?.retryPolicy
    ? data
    : {
        ...data,
        maximumAttempts: data.maximumAttempts.trim() || initial.maximumAttempts,
        backoffCoefficient:
          data.backoffCoefficient.trim() || initial.backoffCoefficient,
      };

export const isPositiveActivityDuration = (
  value: string | null | undefined,
): boolean => {
  const milliseconds = durationStringToMilliseconds(value);
  return (
    milliseconds !== null && Number.isFinite(milliseconds) && milliseconds > 0
  );
};

export const hasOverallActivityTimeout = (data: {
  startToCloseTimeout: string;
  scheduleToCloseTimeout: string;
}): boolean =>
  isPositiveActivityDuration(data.startToCloseTimeout) ||
  isPositiveActivityDuration(data.scheduleToCloseTimeout);

const hasHandoffRetryEdits = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
): boolean =>
  retryFields.some(
    (field) => data[field].trim() && data[field] !== initial[field],
  );

export const isHandoffConfigured = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
  original: ActivityHandoffOptions | null | undefined,
): boolean =>
  original != null ||
  handoffTimeoutFields.some((field) =>
    isPositiveActivityDuration(data[field]),
  ) ||
  hasHandoffRetryEdits(data, initial);

export const handoffOptionsForStart = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
  source?: ActivityHandoffOptions,
): ActivityHandoffOptions | undefined => {
  if (!isHandoffConfigured(data, initial, source)) return undefined;

  const options: ActivityHandoffOptions = {};
  for (const field of handoffTimeoutFields) {
    if (data[field]) options[field] = data[field];
  }

  if (source?.retryPolicy || hasHandoffRetryEdits(data, initial)) {
    const { maximumAttempts, backoffCoefficient } =
      withHandoffRetryNumberDefaults(data, initial, undefined);
    options.retryPolicy = {
      ...(data.initialInterval && { initialInterval: data.initialInterval }),
      ...(data.maximumInterval && { maximumInterval: data.maximumInterval }),
      backoffCoefficient: Number(backoffCoefficient),
      maximumAttempts: Number(maximumAttempts),
      ...(source?.retryPolicy?.nonRetryableErrorTypes && {
        nonRetryableErrorTypes: source.retryPolicy.nonRetryableErrorTypes,
      }),
    };
  }

  return options;
};

export const validateHandoffOptions = (
  data: HandoffOptionsForm,
  {
    handoffConfigured,
    phaseTimeoutsRequired,
  }: {
    handoffConfigured: boolean;
    phaseTimeoutsRequired: boolean;
  },
  context: z.RefinementCtx,
): void => {
  const addIssue = (field: keyof HandoffOptionsForm, message: string) => {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['handoff', field],
      message,
    });
  };

  const validateDuration = (
    field:
      | (typeof handoffTimeoutFields)[number]
      | (typeof retryIntervalFields)[number],
    required = false,
  ) => {
    const milliseconds = durationStringToMilliseconds(data[field] || '0s');
    if (milliseconds === null || !Number.isFinite(milliseconds)) {
      addIssue(
        field,
        translate('standalone-activities.form-handoff-duration-error'),
      );
    } else if (required && milliseconds === 0) {
      addIssue(
        field,
        translate('standalone-activities.form-handoff-timeout-required'),
      );
    }
  };

  validateDuration('startToHandoffTimeout', phaseTimeoutsRequired);
  validateDuration('handoffToCloseTimeout', phaseTimeoutsRequired);
  validateDuration('heartbeatTimeout');
  if (!handoffConfigured) return;

  retryIntervalFields.forEach((field) => validateDuration(field));
  const coefficient = Number(data.backoffCoefficient);
  if (!Number.isFinite(coefficient) || coefficient < 1) {
    addIssue(
      'backoffCoefficient',
      translate('activities.retry-backoff-coefficient-error'),
    );
  }
  const attempts = Number(data.maximumAttempts);
  if (
    !data.maximumAttempts.trim() ||
    !Number.isInteger(attempts) ||
    attempts < 0 ||
    attempts > 2_147_483_647
  ) {
    addIssue(
      'maximumAttempts',
      translate('activities.retry-max-attempts-error'),
    );
  }
};

export type ActivityHandoffUpdate = {
  options: ActivityHandoffOptions;
  paths: string[];
};

const handoffRetryPolicyUpdate = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
  original: ActivityHandoffOptions | null | undefined,
) => {
  const changedFields = retryFields.filter(
    (field) => data[field] !== initial[field],
  );
  if (!changedFields.length) return undefined;

  const fields =
    original && !original.retryPolicy ? retryFields : changedFields;
  const values = {
    initialInterval: data.initialInterval || null,
    maximumInterval: data.maximumInterval || null,
    backoffCoefficient: Number(data.backoffCoefficient),
    maximumAttempts: Number(data.maximumAttempts),
  };

  return {
    retryPolicy: Object.fromEntries(
      fields.map((field) => [field, values[field]]),
    ),
    paths: fields.map((field) => `handoffOptions.retryPolicy.${field}`),
  };
};

export const handoffOptionsUpdate = (
  data: HandoffOptionsForm,
  initial: HandoffOptionsForm,
  original: ActivityHandoffOptions | null | undefined,
): ActivityHandoffUpdate | undefined => {
  if (!isHandoffConfigured(data, initial, original)) return undefined;

  const options: ActivityHandoffOptions = {};
  const paths: string[] = [];
  for (const field of handoffTimeoutFields) {
    if (data[field] !== initial[field]) {
      options[field] = data[field] || '0s';
      paths.push(`handoffOptions.${field}`);
    }
  }

  const retryUpdate = handoffRetryPolicyUpdate(
    withHandoffRetryNumberDefaults(data, initial, original),
    initial,
    original,
  );
  if (retryUpdate) {
    options.retryPolicy = retryUpdate.retryPolicy;
    paths.push(...retryUpdate.paths);
  }

  return paths.length ? { options, paths } : undefined;
};
