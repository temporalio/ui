import type {
  TemporalExtensionPermission,
  TemporalExtensionSlot,
} from '$lib/extensions/types';
import type { IconComponent } from '$lib/io/icon';

export type NamespaceListItem = {
  namespace: string;
  onClick: (namspace: string) => void;
};

export type Optional<T, K extends keyof T = keyof T> = Omit<T, K> &
  Partial<Pick<T, K>>;

export type Replace<T, U extends { [key: string]: unknown }> = Omit<
  T,
  keyof U
> &
  U;

export type Only<O extends object, K extends keyof O> = {
  [X in keyof Pick<O, K>]-?: true;
} & {
  [X in keyof Omit<O, K>]: never;
};

export type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: never };
export type XOR<T, U> = T | U extends object
  ? (Without<T, U> & U) | (Without<U, T> & T)
  : T | U;

/**
 * Given an object with nested properties
 * returns a Union of the valid nested paths concatenated with a `.`
 * @example
 * ```
 * const myNestedObject = {
 *   a: { b: 'c' },
 *   b: 'c',
 * }
 *
 * type MyNestedObject = Leaves<typeof myNestedObject>; // 'b' | 'a.b';
 * ```
 */
export type Leaves<T> = T extends object
  ? {
      [K in keyof T]: `${Exclude<K, symbol>}${Leaves<T[K]> extends never
        ? ''
        : `.${Leaves<T[K]>}`}`;
    }[keyof T]
  : never;

export type Eventual<T> = T | PromiseLike<T>;

export type NamespaceScopedRequest = { namespace: string };

export type NextPageToken = Uint8Array | string;
export type WithNextPageToken = { nextPageToken?: NextPageToken };
export type WithoutNextPageToken<T> = Omit<T, keyof WithNextPageToken>;

export type PaginationCallbacks<T> = {
  onStart?: () => void;
  onUpdate?: (
    full: WithoutNextPageToken<T>,
    current: WithoutNextPageToken<T>,
  ) => void;
  onComplete?: (finalProps: WithoutNextPageToken<T>) => void;
  onError?: (error: unknown) => void;
};

export interface NetworkError {
  statusCode: number;
  statusText: string;
  response: Response;
  message?: string;
}

export type IframeExtensionSandbox = {
  allowDownloads: boolean;
  allowForms: boolean;
  allowModals: boolean;
  allowPopups: boolean;
  allowSameOrigin: boolean;
};

export type IframeExtensionSizing = {
  defaultHeight?: number;
  minHeight?: number;
  maxHeight?: number;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
};

export type IframeExtension = {
  id: string;
  title: string;
  slot: TemporalExtensionSlot;
  src: string;
  allowedOrigin: string;
  routePatterns: string[];
  sandbox: IframeExtensionSandbox;
  sizing: IframeExtensionSizing;
  permissions: TemporalExtensionPermission[];
};

export type CustomUISettings = {
  enabled: boolean;
  iframeExtensions: IframeExtension[];
};

export type BannerColor =
  | 'neutral'
  | 'info'
  | 'warning'
  | 'success'
  | 'danger'
  | 'error'
  | 'accent';

export type BannerSettings = {
  text: string;
  color: BannerColor;
};

export type Settings = {
  banner: BannerSettings;
  auth: {
    enabled: boolean;
    options: string[] | null;
    redirectToProvider: boolean;
    sessionManagement?: 'external';
    user?: { displayName: string };
  };
  baseUrl: string;
  codec: {
    endpoint?: string;
    passAccessToken?: boolean;
    includeCredentials?: boolean;
    customErrorMessage?: {
      default?: {
        message?: string;
        link?: string;
      };
    };
  };
  defaultNamespace: string;
  disableWriteActions: boolean;
  workflowTerminateDisabled: boolean;
  workflowCancelDisabled: boolean;
  workflowSignalDisabled: boolean;
  workflowUpdateDisabled: boolean;
  workflowResetDisabled: boolean;
  workflowPauseDisabled: boolean;
  hideWorkflowQueryErrors: boolean;
  batchActionsDisabled: boolean;
  startWorkflowDisabled: boolean;
  refreshWorkflowCountsDisabled: boolean;
  activityCommandsDisabled: boolean;
  customUi: CustomUISettings;
  showTemporalSystemNamespace: boolean;
  navCollapsedByDefault: boolean;
  feedbackURL: string;
  disableNewsFetch: boolean;
  notifyOnNewVersion: boolean;
  distribution?: string;
  distributionVersion?: string;
  supportURL?: string;
  runtimeEnvironment: {
    isCloud: boolean;
    isLocal: boolean;
    envOverride: boolean;
  };
  version: string;
};

export type User = {
  accessToken?: string;
  idToken?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  middle_name?: string;
  nickname?: string;
  preferred_username?: string;
  profile?: string;
  picture?: string;
  website?: string;
  email?: string;
  email_verified?: boolean;
  gender?: string;
  birthdate?: string;
  zoneinfo?: string;
  locale?: string;
  phone_number?: string;
  phone_number_verified?: boolean;
  address?: string;
  updated_at?: string;
  sub?: string;
  //eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};
export type ClusterInformation = import('$lib/types').GetClusterInfoResponse;
export type SystemInformation = import('$lib/types').GetSystemInfoResponse;

export type SelectOptionValue = number | string | boolean | undefined;

export type BooleanString = 'true' | 'false';

export type DataEncoderStatus = 'notRequested' | 'success' | 'error';

export type NavLinkItem = {
  href: string;
  Icon: IconComponent;
  label: string;
  testId?: string;
  tooltip?: string;
  external?: boolean;
  enabled?: boolean;
  hidden?: boolean;
  animate?: boolean;
  isActive?: (path: string) => boolean;
};
