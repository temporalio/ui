import { z } from 'zod/v3';

import {
  HOURS,
  MILLISECONDS,
  MINUTES,
  parseDuration,
  SECONDS,
} from '$lib/holocene/duration-input/duration-input.svelte';
import {
  buildAgentCoreComputeConfig,
  buildGcpCloudRunComputeConfig,
  buildLambdaComputeConfig,
  buildModalComputeConfig,
  decodeAgentCoreProviderDetails,
  decodeGcpCloudRunProviderDetails,
  decodeLambdaProviderDetails,
  decodeModalProviderDetails,
  decodeScalerDetails,
} from '$lib/services/deployments-service';
import type {
  ComputeConfig,
  ComputeConfigScalingGroup,
} from '$lib/types/deployments';

import {
  COMPUTE_PROVIDER_VALUES,
  COMPUTE_PROVIDERS,
  computeProviderFromType,
  type ComputeProviderReleaseStage,
  type ComputeProviderValue,
  unhandledProvider,
} from './compute-providers';

const scalingFields = {
  scaleUpCooloffMs: z.number().int().min(0).optional(),
  scaleUpBacklogThreshold: z.number().int().min(0).optional(),
  maxWorkerLifetimeMs: z.number().int().min(0).optional(),
  metricsPollIntervalMs: z.number().int().min(10000).optional(),
};

export const scaleDownStabilizationUnits = [
  HOURS,
  MINUTES,
  SECONDS,
  MILLISECONDS,
];

export const defaultScaleDownStabilization = '90s';

const durationPattern = /^\d+(\.\d+)?s$/;

// `0.1 * 1000` is `100.00000000000001` in binary floating point; round to
// nanosecond precision to strip that noise before testing for whole
// milliseconds, matching what the duration input does when it displays a value.
const stripFloatNoise = (n: number): number => Math.round(n * 1e9) / 1e9;

const durationToMs = (duration: string): number =>
  stripFloatNoise(Number(parseDuration(duration)) * 1000);

export const scaleDownStabilizationToMs = (duration: string): number =>
  Math.round(durationToMs(duration));

export const msToScaleDownStabilization = (ms: number): string =>
  `${ms / 1000}s`;

const scaleDownStabilizationField = z
  .string()
  .refine((val) => durationPattern.test(val), {
    message: 'Enter a duration in seconds, such as 90s',
  })
  .refine((val) => Number.isInteger(durationToMs(val)), {
    message: 'Duration must be a whole number of milliseconds',
  })
  .default(defaultScaleDownStabilization);

// AgentCore takes the Runtime *Endpoint* ARN, not the Runtime ARN: the
// provider parses the runtime id and endpoint name out of it and rejects
// anything else. See parseAgentCoreEndpointARN in temporal-auto-scaled-workers.
const AGENT_CORE_ENDPOINT_ARN =
  /^arn:aws:bedrock-agentcore:[a-z0-9-]+:\d{12}:runtime\/[^/]+\/runtime-endpoint\/[^/]+$/;

const providerFields = {
  provider: z.enum(COMPUTE_PROVIDER_VALUES),
  lambdaArn: z.string().default(''),
  agentCoreEndpointArn: z.string().default(''),
  iamRoleArn: z.string().default(''),
  roleExternalId: z.string().default(''),
  gcpProject: z.string().default(''),
  gcpRegion: z.string().default(''),
  gcpWorkerPool: z.string().default(''),
  gcpServiceAccount: z.string().default(''),
  modalAppName: z.string().default(''),
  modalFunctionName: z.string().default(''),
  modalEnvironment: z.string().default(''),
  modalWorkspaceId: z.string().default(''),
  modalAppVersion: z.string().default(''),
  minReplicas: z.number().int().min(0).max(2_147_483_647).default(0),
  maxReplicas: z.number().int().min(1).max(2_147_483_647).default(30),
  initialReplicas: z.number().int().min(0).max(2_147_483_647).default(0),
  utilizationTarget: z.number().gt(0).max(1).default(0.8),
  scaleDownStabilization: scaleDownStabilizationField,
};

// Lambda and AgentCore are both invoked through an assumed IAM role, so they
// take the same Access fields and validate them identically.
const validateAwsAccessFields = (
  data: z.infer<z.ZodObject<typeof providerFields>>,
  ctx: z.RefinementCtx,
) => {
  if (!data.iamRoleArn) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['iamRoleArn'],
      message: 'IAM Role ARN is required',
    });
  } else if (!/^arn:aws:iam::\d{12}:role\/.+$/.test(data.iamRoleArn)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['iamRoleArn'],
      message: 'Invalid IAM Role ARN format',
    });
  }
  if (!data.roleExternalId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['roleExternalId'],
      message: 'External ID is required',
    });
  }
};

const validateProviderFields = (
  data: z.infer<z.ZodObject<typeof providerFields>>,
  ctx: z.RefinementCtx,
) => {
  switch (data.provider) {
    case 'agentcore':
      validateAgentCoreFields(data, ctx);
      return;
    case 'lambda':
      validateLambdaFields(data, ctx);
      return;
    case 'cloud-run':
      validateCloudRunFields(data, ctx);
      return;
    case 'modal':
      validateModalFields(data, ctx);
      return;
    default:
      unhandledProvider(data.provider);
  }
};

type ProviderFieldValues = z.infer<z.ZodObject<typeof providerFields>>;

const validateAgentCoreFields = (
  data: ProviderFieldValues,
  ctx: z.RefinementCtx,
) => {
  if (!data.agentCoreEndpointArn) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['agentCoreEndpointArn'],
      message: 'Agent Runtime Endpoint ARN is required',
    });
  } else if (!AGENT_CORE_ENDPOINT_ARN.test(data.agentCoreEndpointArn)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['agentCoreEndpointArn'],
      message: 'Invalid Agent Runtime Endpoint ARN format',
    });
  }
  validateAwsAccessFields(data, ctx);
};

const validateLambdaFields = (
  data: ProviderFieldValues,
  ctx: z.RefinementCtx,
) => {
  if (!data.lambdaArn) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['lambdaArn'],
      message: 'Lambda ARN is required',
    });
  } else if (
    !/^arn:aws:lambda:[a-z0-9-]+:\d{12}:function:.+$/.test(data.lambdaArn)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['lambdaArn'],
      message: 'Invalid Lambda ARN format',
    });
  }
  validateAwsAccessFields(data, ctx);
};

const validateModalFields = (
  data: ProviderFieldValues,
  ctx: z.RefinementCtx,
) => {
  if (!data.modalAppName)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['modalAppName'],
      message: 'App Name is required',
    });
  if (!data.modalFunctionName)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['modalFunctionName'],
      message: 'Function Name is required',
    });
  if (!data.modalEnvironment)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['modalEnvironment'],
      message: 'Environment is required',
    });
  if (data.modalAppVersion && !/^\d+$/.test(data.modalAppVersion))
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['modalAppVersion'],
      message: 'Version must be a non-negative whole number',
    });
};

const validateCloudRunFields = (
  data: ProviderFieldValues,
  ctx: z.RefinementCtx,
) => {
  if (!data.gcpProject)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gcpProject'],
      message: 'GCP Project ID is required',
    });
  if (!data.gcpRegion)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gcpRegion'],
      message: 'GCP Region is required',
    });
  if (!data.gcpWorkerPool)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gcpWorkerPool'],
      message: 'Worker Pool is required',
    });
  if (!data.gcpServiceAccount)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gcpServiceAccount'],
      message: 'Service Account is required',
    });
  if (data.minReplicas > data.maxReplicas)
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['minReplicas'],
      message: 'Min Replicas must be less than or equal to Max Replicas',
    });
  if (
    data.initialReplicas < data.minReplicas ||
    data.initialReplicas > data.maxReplicas
  )
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['initialReplicas'],
      message: 'Initial Replicas must be between Min and Max Replicas',
    });
};

const deploymentNameField = z
  .string()
  .min(3, 'Name must be at least 3 characters')
  .max(100)
  .regex(/^[a-z][a-z0-9-]*$/, 'Must be lowercase, alphanumeric with hyphens');

const buildIdField = z.string().min(1, 'Build ID is required');

export const createDeploymentSchema = z
  .object({
    name: deploymentNameField,
    buildId: buildIdField,
    ...providerFields,
    ...scalingFields,
  })
  .superRefine(validateProviderFields);

export const createVersionSchema = z
  .object({
    buildId: buildIdField,
    ...providerFields,
    ...scalingFields,
  })
  .superRefine(validateProviderFields);

// When each region holds its own compute, the form checks only the fields it
// owns. validateRegionValues checks each region's compute.
export const multiRegionCreateDeploymentSchema = z
  .object({ name: deploymentNameField, buildId: buildIdField })
  .passthrough();

export const multiRegionCreateVersionSchema = z
  .object({ buildId: buildIdField })
  .passthrough();

export const multiRegionEditVersionSchema = z.object({}).passthrough();

export const editVersionSchema = z
  .object({
    ...providerFields,
    ...scalingFields,
  })
  .superRefine(validateProviderFields);

export type CreateDeploymentFormData = z.infer<typeof createDeploymentSchema>;
export type CreateVersionFormData = z.infer<typeof createVersionSchema>;
export type EditVersionFormData = z.infer<typeof editVersionSchema>;

export type ComputeFormValues = z.infer<z.ZodObject<typeof providerFields>> &
  Partial<z.infer<z.ZodObject<typeof scalingFields>>>;

/** The compute a highly available Namespace runs in one of its regions. */
export type RegionComputeValues = {
  regionId: string;
  values: ComputeFormValues;
  /**
   * False for the primary, which saves as the unscoped default group: it runs
   * wherever no scoped group matches, as every group did before regions.
   */
  scoped?: boolean;
  /** The group's name when it already exists, so an edit keeps it. */
  name?: string;
  /** A problem with the resource that the schema cannot see, such as its region. */
  resourceError?: { field: keyof ComputeFormValues; message: string };
};

export type ComputeFieldErrors = Partial<
  Record<keyof ComputeFormValues, string[]>
>;

/**
 * Validates each region with the same rules as a single-region Version.
 * Returns the field errors of each region that fails, keyed by region.
 */
/**
 * Whether the regions save as region groups. One unscoped entry is a
 * single-region Version; a replica on its own is scoped, so it still saves
 * as a group for its region.
 */
export const savesRegionGroups = (
  entries: readonly RegionComputeValues[],
): boolean => entries.length > 1 || entries.some(({ scoped = true }) => scoped);

export const validateRegionValues = (
  entries: readonly RegionComputeValues[],
): Record<string, ComputeFieldErrors> =>
  Object.fromEntries(
    entries.flatMap(({ regionId, values, resourceError }) => {
      const result = editVersionSchema.safeParse(values);
      const errors: ComputeFieldErrors = result.success
        ? {}
        : (result.error.flatten().fieldErrors as ComputeFieldErrors);
      // The schema's own error on the field comes first, e.g. a malformed ARN.
      if (resourceError && !errors[resourceError.field]) {
        errors[resourceError.field] = [resourceError.message];
      }
      return Object.keys(errors).length ? [[regionId, errors]] : [];
    }),
  );

// The single place that maps a provider choice onto a ComputeConfig. Every
// create/edit page routes through here so a new provider is one branch, not a
// ternary in each page.
export const buildComputeConfigFromForm = (
  data: ComputeFormValues,
): ComputeConfig => {
  const invokeScaling = {
    roleExternalId: data.roleExternalId,
    scaleUpCooloffMs: data.scaleUpCooloffMs,
    scaleUpBacklogThreshold: data.scaleUpBacklogThreshold,
    maxWorkerLifetimeMs: data.maxWorkerLifetimeMs,
    metricsPollIntervalMs: data.metricsPollIntervalMs,
  };

  switch (data.provider) {
    case 'lambda':
      return buildLambdaComputeConfig(
        data.lambdaArn,
        data.iamRoleArn,
        invokeScaling,
      );
    case 'agentcore':
      return buildAgentCoreComputeConfig(
        data.agentCoreEndpointArn,
        data.iamRoleArn,
        invokeScaling,
      );
    case 'cloud-run':
      return buildGcpCloudRunComputeConfig(
        data.gcpProject,
        data.gcpRegion,
        data.gcpWorkerPool,
        data.gcpServiceAccount,
        {
          minReplicas: data.minReplicas,
          maxReplicas: data.maxReplicas,
          initialReplicas: data.initialReplicas,
          utilizationTarget: data.utilizationTarget,
          scaleDownStabilizationMs: scaleDownStabilizationToMs(
            data.scaleDownStabilization,
          ),
        },
      );
    case 'modal':
      return buildModalComputeConfig(
        data.modalAppName,
        data.modalFunctionName,
        data.modalEnvironment,
        data.modalWorkspaceId,
        data.modalAppVersion,
        invokeScaling,
      );
    default:
      return unhandledProvider(data.provider);
  }
};

/**
 * One scaling group per Namespace region, for a highly available Namespace.
 *
 * A group per region rather than one group listing several, because the
 * resource is regional: a Lambda ARN names its region, so the two regions
 * cannot share a group even when every other setting matches.
 * `region_ids` is repeated and would allow the shared shape, which is what a
 * provider with a non-regional resource would use.
 *
 * The group takes the region's own identifier as its name. The name is free
 * text as far as the API is concerned and `region_ids` is what actually
 * decides where a group runs, but a map keyed by something meaningful is
 * easier to read in a diff and in an error message than `group-1`.
 */
/** The group a single-region Version saves, and an HA Version's primary. */
export const DEFAULT_SCALING_GROUP = 'default';

export const buildComputeConfigForRegions = (
  entries: readonly RegionComputeValues[],
): ComputeConfig => ({
  scalingGroups: Object.fromEntries(
    entries.map(({ regionId, values, scoped = true, name }) => {
      // Each provider builder emits exactly one group, which is the group this
      // region needs; only its name and its regions are added here.
      const built = buildComputeConfigFromForm(values);
      const [group] = Object.values(built.scalingGroups ?? {});
      return scoped
        ? [name ?? regionId, { ...group, regionIds: [regionId] }]
        : [name ?? DEFAULT_SCALING_GROUP, group];
    }),
  ),
});

export type ComputeProviderOption = {
  value: ComputeProviderValue;
  disabled?: boolean;
  disabledReason?: string;
  hidden?: boolean;
  releaseStage?: ComputeProviderReleaseStage;
};

/**
 * Re-exported so the many modules already importing these from here keep
 * working. COMPUTE_PROVIDERS is the source.
 */
export type {
  ComputeProviderReleaseStage,
  ComputeProviderValue,
} from './compute-providers';

/** Stated once, in the registry. Spelled out so the annotation checks every provider. */
export const defaultReleaseStage: Record<
  ComputeProviderValue,
  ComputeProviderReleaseStage
> = {
  lambda: COMPUTE_PROVIDERS.lambda.releaseStage,
  agentcore: COMPUTE_PROVIDERS.agentcore.releaseStage,
  'cloud-run': COMPUTE_PROVIDERS['cloud-run'].releaseStage,
  modal: COMPUTE_PROVIDERS.modal.releaseStage,
};

interface InitialComputeProviderOptions {
  provider?: ComputeProviderValue;
  providers?: readonly ComputeProviderOption[];
}

const EVERY_PROVIDER: readonly ComputeProviderOption[] =
  COMPUTE_PROVIDER_VALUES.map((value) => ({ value }));

/**
 * The provider a form starts on: the one asked for when it is offered, else
 * the first one offered. Undefined when nothing is offered, so the page says
 * so rather than showing a provider the Namespace cannot use.
 */
export const getInitialComputeProvider = ({
  provider,
  providers = EVERY_PROVIDER,
}: InitialComputeProviderOptions = {}): ComputeProviderValue | undefined => {
  const requested = providers.find((option) => option.value === provider);
  if (requested && !requested.hidden) return requested.value;
  return providers.find(({ disabled, hidden }) => !disabled && !hidden)?.value;
};

export { interpolateTerraformTemplate } from './terraform-template';

/**
 * The provider fields a compute form edits, as one object. Each consumer holds
 * an object with these keys (a superforms store, or a per-region entry), and
 * ComputeFields binds it with one `bind:values`.
 */
export type ComputeFieldValues = {
  lambdaArn: string;
  agentCoreEndpointArn: string;
  iamRoleArn: string;
  roleExternalId: string;
  gcpProject: string;
  gcpRegion: string;
  gcpWorkerPool: string;
  gcpServiceAccount: string;
  modalAppName: string;
  modalFunctionName: string;
  modalEnvironment: string;
  modalWorkspaceId: string;
  modalAppVersion: string;
  minReplicas: number;
  maxReplicas: number;
  initialReplicas: number;
  utilizationTarget: number;
  scaleDownStabilization: string;
  scaleUpCooloffMs?: number;
  scaleUpBacklogThreshold?: number;
  maxWorkerLifetimeMs?: number;
  metricsPollIntervalMs?: number;
};

/** A read/write pair standing in for one field of a ComputeFieldValues. */
export type FieldAccessor<T> = { get(): T; set(value: T): void };

/**
 * A values object that reads and writes `base`, except for the fields
 * `overrides` names. The high availability form uses it: a replica's ARN is
 * derived from the primary's until someone edits it, so a write must land on
 * the override, not on the derived value.
 */
export const fieldValuesWith = (
  base: ComputeFieldValues,
  overrides: Partial<{
    [K in keyof ComputeFieldValues]: FieldAccessor<ComputeFieldValues[K]>;
  }>,
): ComputeFieldValues => {
  const target = {} as ComputeFieldValues;
  const keys = Object.keys(base) as (keyof ComputeFieldValues)[];
  const named = Object.keys(overrides) as (keyof ComputeFieldValues)[];
  const record = base as Record<string, unknown>;
  for (const key of new Set([...keys, ...named])) {
    // Narrowed to one accessor: the mapped type makes `set` take the
    // intersection of every field's type, which is never.
    const override = overrides[key] as FieldAccessor<unknown> | undefined;
    Object.defineProperty(target, key, {
      enumerable: true,
      get: () => (override ? override.get() : record[key]),
      set: (value: unknown) => {
        if (override) override.set(value);
        else record[key] = value;
      },
    });
  }
  return target;
};

export type ComputeInitialValues = {
  provider?: ComputeProviderValue;
  // Every field is optional: a provider supplies only its own, so a saved
  // Modal group carries no Lambda ARN and no role.
  lambdaArn?: string;
  agentCoreEndpointArn?: string;
  iamRoleArn?: string;
  roleExternalId?: string;
  gcpProject?: string;
  gcpRegion?: string;
  gcpWorkerPool?: string;
  gcpServiceAccount?: string;
  modalAppName?: string;
  modalFunctionName?: string;
  modalEnvironment?: string;
  modalWorkspaceId?: string;
  modalAppVersion?: string;
  minReplicas?: number;
  maxReplicas?: number;
  initialReplicas?: number;
  utilizationTarget?: number;
  scaleDownStabilization?: string;
  scaleUpCooloffMs?: number;
  scaleUpBacklogThreshold?: number;
  maxWorkerLifetimeMs?: number;
  metricsPollIntervalMs?: number;
};

type SavedProviderFields = Pick<
  ComputeInitialValues,
  | 'lambdaArn'
  | 'agentCoreEndpointArn'
  | 'iamRoleArn'
  | 'roleExternalId'
  | 'gcpProject'
  | 'gcpRegion'
  | 'gcpWorkerPool'
  | 'gcpServiceAccount'
  | 'modalAppName'
  | 'modalFunctionName'
  | 'modalEnvironment'
  | 'modalWorkspaceId'
  | 'modalAppVersion'
>;

const NO_PROVIDER_FIELDS: SavedProviderFields = {
  lambdaArn: '',
  agentCoreEndpointArn: '',
  iamRoleArn: '',
  roleExternalId: '',
};

/**
 * The provider fields a saved group holds. The decoders read the API's
 * provider type, so the group is given that type first: a group saved with
 * the short name reads the same as one saved with the API name.
 */
const savedProviderFields = (
  provider: ComputeProviderValue | undefined,
  group: ComputeConfigScalingGroup | undefined,
): SavedProviderFields => {
  if (!provider || !group) return NO_PROVIDER_FIELDS;
  const providerType = COMPUTE_PROVIDERS[provider].providerType;
  const config: ComputeConfig = {
    scalingGroups: {
      group: {
        ...group,
        providerType,
        provider: group.provider && { ...group.provider, type: providerType },
      },
    },
  };
  switch (provider) {
    case 'lambda': {
      const lambda = decodeLambdaProviderDetails(config);
      return {
        ...NO_PROVIDER_FIELDS,
        lambdaArn: lambda.lambdaArn ?? '',
        iamRoleArn: lambda.iamRoleArn ?? '',
        roleExternalId: lambda.roleExternalId ?? '',
      };
    }
    case 'agentcore': {
      const agentCore = decodeAgentCoreProviderDetails(config);
      return {
        ...NO_PROVIDER_FIELDS,
        agentCoreEndpointArn: agentCore.agentCoreEndpointArn ?? '',
        iamRoleArn: agentCore.iamRoleArn ?? '',
        roleExternalId: agentCore.roleExternalId ?? '',
      };
    }
    case 'cloud-run': {
      const gcp = decodeGcpCloudRunProviderDetails(config);
      return {
        ...NO_PROVIDER_FIELDS,
        gcpProject: gcp.gcpProject,
        gcpRegion: gcp.gcpRegion,
        gcpWorkerPool: gcp.gcpWorkerPool,
        gcpServiceAccount: gcp.gcpServiceAccount,
      };
    }
    case 'modal': {
      const modal = decodeModalProviderDetails(config);
      return {
        ...NO_PROVIDER_FIELDS,
        modalAppName: modal.modalAppName ?? '',
        modalFunctionName: modal.modalFunctionName ?? '',
        modalEnvironment: modal.modalEnvironment ?? '',
        modalWorkspaceId: modal.modalWorkspaceId ?? '',
        modalAppVersion: modal.modalAppVersion ?? '',
      };
    }
    default:
      return unhandledProvider(provider);
  }
};

/** Reads one saved scaling group back into a form's values. */
export const formValuesFromGroup = (
  group: ComputeConfigScalingGroup | undefined,
): ComputeInitialValues => {
  // The group names its provider. With no group, or a provider this UI does
  // not know, there is none: a page must not show another provider's fields.
  const provider = computeProviderFromType(
    group?.providerType ?? group?.provider?.type,
  );
  const scaler = decodeScalerDetails({
    scalingGroups: group ? { group } : {},
  });
  return {
    provider,
    ...savedProviderFields(provider, group),
    scaleUpCooloffMs: scaler.scaleUpCooloffMs,
    scaleUpBacklogThreshold: scaler.scaleUpBacklogThreshold,
    maxWorkerLifetimeMs: scaler.maxWorkerLifetimeMs,
    metricsPollIntervalMs: scaler.metricsPollIntervalMs,
    minReplicas: scaler.minReplicas,
    maxReplicas: scaler.maxReplicas,
    initialReplicas: scaler.initialReplicas,
    utilizationTarget: scaler.utilizationTarget,
    scaleDownStabilization:
      scaler.scaleDownStabilizationMs === undefined
        ? undefined
        : msToScaleDownStabilization(scaler.scaleDownStabilizationMs),
  };
};

/**
 * The one provider every saved group of a Version uses. Undefined when there
 * is no group, when a group's provider is one this UI does not know, or when
 * the groups use different providers: a page cannot edit such a Version
 * without saving one provider over another.
 */
export const savedComputeProvider = (
  config: ComputeConfig | undefined,
): ComputeProviderValue | undefined => {
  const providers = Object.values(config?.scalingGroups ?? {}).map((group) =>
    computeProviderFromType(group.providerType ?? group.provider?.type),
  );
  const [first] = providers;
  return first && providers.every((provider) => provider === first)
    ? first
    : undefined;
};
