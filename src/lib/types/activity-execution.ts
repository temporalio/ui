import type { temporal } from '@temporalio/proto';

import type { Callback } from '$lib/types/nexus';

import type { Failure, Payloads } from '.';
import type {
  DecodedWorkflowSearchAttributes,
  WorkflowSearchAttributes,
} from './workflows';

// Enum values arrive over REST/JSON as their SCREAMING_SNAKE names, so these are
// string unions of the proto enum keys (not the numeric proto enum). Keying off
// the generated proto enums ties them to the current API so they can't drift.
export type ActivityExecutionStatus =
  keyof typeof import('@temporalio/proto').temporal.api.enums.v1.ActivityExecutionStatus;

export type PendingActivityState =
  | keyof typeof import('@temporalio/proto').temporal.api.enums.v1.PendingActivityState
  | 'PENDING_ACTIVITY_STATE_HANDED_OFF'; // TODO: remove once the proto enum includes this state

export type ActivityIdReusePolicy =
  keyof typeof import('@temporalio/proto').temporal.api.enums.v1.ActivityIdReusePolicy;

export type ActivityIdConflictPolicy =
  keyof typeof import('@temporalio/proto').temporal.api.enums.v1.ActivityIdConflictPolicy;

export const ACTIVITY_ID_REUSE_POLICIES = [
  'ACTIVITY_ID_REUSE_POLICY_UNSPECIFIED',
  'ACTIVITY_ID_REUSE_POLICY_ALLOW_DUPLICATE',
  'ACTIVITY_ID_REUSE_POLICY_ALLOW_DUPLICATE_FAILED_ONLY',
  'ACTIVITY_ID_REUSE_POLICY_REJECT_DUPLICATE',
] as const satisfies readonly ActivityIdReusePolicy[];

export const ACTIVITY_ID_CONFLICT_POLICIES = [
  'ACTIVITY_ID_CONFLICT_POLICY_UNSPECIFIED',
  'ACTIVITY_ID_CONFLICT_POLICY_FAIL',
  'ACTIVITY_ID_CONFLICT_POLICY_USE_EXISTING',
] as const satisfies readonly ActivityIdConflictPolicy[];

export const activityIDReusePolicyOptions = ACTIVITY_ID_REUSE_POLICIES.filter(
  (policy) => policy !== 'ACTIVITY_ID_REUSE_POLICY_UNSPECIFIED',
);
export const activityIDConflictPolicyOptions =
  ACTIVITY_ID_CONFLICT_POLICIES.filter(
    (policy) => policy !== 'ACTIVITY_ID_CONFLICT_POLICY_UNSPECIFIED',
  );

export type ActivityExecutionOutcome =
  | {
      result: Payloads;
    }
  | {
      failure: Failure;
    };

interface RetryPolicy {
  initialInterval: string;
  backoffCoefficient: number;
  maximumInterval: string;
  maximumAttempts: number;
}

// TODO: Use the generated handoff option types once @temporalio/proto exposes
// IActivityOptions.handoffOptions. Keep duration values as REST strings.
export type ActivityHandoffOptions = {
  startToHandoffTimeout?: string | null;
  handoffToCloseTimeout?: string | null;
  heartbeatTimeout?: string | null;
  retryPolicy?:
    | (Partial<Omit<RetryPolicy, 'initialInterval' | 'maximumInterval'>> & {
        initialInterval?: string | null;
        maximumInterval?: string | null;
        nonRetryableErrorTypes?: string[];
      })
    | null;
};

export type ResolvedPrincipal = {
  type?: string;
  nameAtWriteTime?: string;
};

export interface ActivityExecutionInfo extends Omit<
  temporal.api.activity.v1.IActivityExecutionInfo,
  | 'status'
  | 'runState'
  | 'scheduleToCloseTimeout'
  | 'scheduleToStartTimeout'
  | 'startToCloseTimeout'
  | 'heartbeatTimeout'
  | 'executionDuration'
  | 'stateTransitionCount'
  | 'totalHeartbeatCount'
  | 'currentRetryInterval'
  | 'executionTime'
  | 'startDelay'
  | 'lastFailure'
  | 'handoffTime'
  | 'handoffOptions'
> {
  status: ActivityExecutionStatus;
  runState?: PendingActivityState;
  scheduleToCloseTimeout: string;
  scheduleToStartTimeout: string;
  startToCloseTimeout: string;
  heartbeatTimeout: string;
  executionDuration?: string;
  stateTransitionCount: string;
  totalHeartbeatCount?: string;
  currentRetryInterval: string;
  searchAttributes: WorkflowSearchAttributes;
  sdkName?: string;
  sdkVersion?: string;
  executionTime?: string;
  startDelay?: string;
  handoffTime?: string | null;
  handoffOptions?: ActivityHandoffOptions | null;
  startedByPrincipal?: ResolvedPrincipal | null;
  lastWorkerPrincipal?: ResolvedPrincipal | null;
  closedByPrincipal?: ResolvedPrincipal | null;
  lastFailure?:
    | (Omit<Failure, 'applicationFailureInfo'> & {
        applicationFailureInfo?:
          | (Omit<
              temporal.api.failure.v1.IApplicationFailureInfo,
              'nextRetryDelay'
            > & { nextRetryDelay?: string | null })
          | null;
      })
    | null;
}

export type ActivityExecutionListInfo = Omit<
  ActivityExecutionInfo,
  'searchAttributes'
> & {
  searchAttributes: DecodedWorkflowSearchAttributes;
};

export interface ActivityExecution {
  runId: string;
  info: ActivityExecutionInfo;
  input?: Payloads;
  outcome?: ActivityExecutionOutcome;
  callbacks?: Callback[];
  longPollToken?: string;
}

export interface StartActivityExecutionRequest extends Omit<
  temporal.api.workflowservice.v1.IStartActivityExecutionRequest,
  | 'startToCloseTimeout'
  | 'scheduleToCloseTimeout'
  | 'scheduleToStartTimeout'
  | 'heartbeatTimeout'
  | 'handoffOptions'
  | 'retryPolicy'
  | 'startDelay'
> {
  startToCloseTimeout?: string;
  scheduleToCloseTimeout?: string;
  scheduleToStartTimeout?: string;
  heartbeatTimeout?: string;
  handoffOptions?: ActivityHandoffOptions;
  retryPolicy?: Partial<RetryPolicy>;
  startDelay?: string;
}
