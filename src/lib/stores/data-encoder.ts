import { derived } from 'svelte/store';

import { page } from '$lib/stores/page';
import { getCodecEndpoint } from '$lib/utilities/get-codec';

import { lastDataConverterStatus } from './data-converter-config';
import {
  codecEndpoint,
  lastDataEncoderStatus,
  overrideRemoteCodecConfiguration,
} from './data-encoder-config';

type DataEncoder = {
  namespace: string;
  settingsEndpoint?: string;
  settingsPassAccessToken: boolean;
  settingsIncludeCredentials: boolean;
  endpoint: string | null;
  customErrorMessage: string;
  customErrorLink: string;
  hasNotRequested: boolean;
  hasError: boolean;
  hasSuccess: boolean;
};

export const dataEncoder = derived(
  [
    page,
    codecEndpoint,
    overrideRemoteCodecConfiguration,
    lastDataEncoderStatus,
    lastDataConverterStatus,
  ],
  ([
    $page,
    _codecEndpoint,
    _overrideRemoteCodecConfiguration,
    $lastDataEncoderStatus,
    $lastDataConverterStatus,
  ]): DataEncoder => {
    const namespace = $page.params.namespace ?? '';
    const settingsEndpoint = $page?.data?.settings?.codec?.endpoint;
    const customErrorMessage =
      $page?.data?.settings?.codec?.customErrorMessage?.default?.message || '';
    const customErrorLink =
      $page?.data?.settings?.codec?.customErrorMessage?.default?.link || '';

    const settingsPassAccessToken = Boolean(
      $page?.data?.settings?.codec?.passAccessToken,
    );
    const settingsIncludeCredentials = Boolean(
      $page?.data?.settings?.codec?.includeCredentials,
    );
    const endpoint = getCodecEndpoint($page?.data?.settings);
    const hasNotRequested = endpoint
      ? $lastDataEncoderStatus === 'notRequested'
      : $lastDataConverterStatus === 'notRequested';
    const hasError = endpoint
      ? $lastDataEncoderStatus === 'error'
      : $lastDataConverterStatus === 'error';
    const hasSuccess = endpoint
      ? $lastDataEncoderStatus === 'success'
      : $lastDataConverterStatus === 'success';

    return {
      namespace,
      settingsEndpoint,
      settingsPassAccessToken,
      settingsIncludeCredentials,
      endpoint,
      customErrorMessage,
      customErrorLink,
      hasNotRequested,
      hasError,
      hasSuccess,
    };
  },
);
