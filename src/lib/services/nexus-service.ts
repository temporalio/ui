import type { PaginatedRequest } from '$lib/holocene/table/paginated-table/api-paginated.svelte';
import type { NextPageToken } from '$lib/types/global';
import type { NexusEndpoint } from '$lib/types/nexus';
import { stringifyWithBigInt } from '$lib/utilities/parse-with-big-int';
import { requestFromAPI } from '$lib/utilities/request-from-api';
import { routeForApi } from '$lib/utilities/route-for-api';

type NexusEndpoints = {
  endpoints?: NexusEndpoint[];
  nextPageToken?: NextPageToken;
};

export const fetchPaginatedNexusEndpoints = async (
  search: string = '',
  request = fetch,
): Promise<PaginatedRequest<NexusEndpoint>> => {
  return (pageSize = 100, token = '') => {
    const route = routeForApi('nexus-endpoints');
    return requestFromAPI<NexusEndpoints>(route, {
      request,
      params: {
        name: search,
        pageSize: String(pageSize),
        nextPageToken: token,
      },
    }).then((response) => {
      const { endpoints, nextPageToken } = response ?? {};
      return {
        items: endpoints ?? [],
        nextPageToken: nextPageToken ? String(nextPageToken) : '',
      };
    });
  };
};

export const fetchNexusEndpoint = async (
  id: string,
  request = fetch,
): Promise<{ endpoint: NexusEndpoint }> => {
  const route = routeForApi('nexus-endpoint', { endpointId: id });
  const endpoint = await requestFromAPI<{ endpoint: NexusEndpoint }>(route, {
    request,
    notifyOnError: false,
  });
  return endpoint ?? { endpoint: {} };
};

export const createNexusEndpoint = async (
  body: Partial<NexusEndpoint> & { projectId?: string },
  request = fetch,
): Promise<NexusEndpoint> => {
  const route = routeForApi('nexus-endpoints');
  const endpoint: NexusEndpoint =
    (await requestFromAPI<NexusEndpoint>(route, {
      request,
      options: {
        method: 'POST',
        body: stringifyWithBigInt({
          ...body,
        }),
      },
      notifyOnError: false,
    })) ?? {};
  return endpoint;
};

export const updateNexusEndpoint = async (
  id: string,
  body: Partial<NexusEndpoint>,
  request = fetch,
): Promise<NexusEndpoint> => {
  const route = routeForApi('nexus-endpoint.update', { endpointId: id });
  const endpoint: NexusEndpoint =
    (await requestFromAPI<NexusEndpoint>(route, {
      request,
      options: {
        method: 'POST',
        body: stringifyWithBigInt({
          ...body,
        }),
      },
      notifyOnError: false,
    })) ?? {};
  return endpoint;
};

export const deleteNexusEndpoint = async (
  id: string,
  version: string,
  request = fetch,
): Promise<NexusEndpoint> => {
  const route = routeForApi('nexus-endpoint', { endpointId: id });
  const endpoint: NexusEndpoint =
    (await requestFromAPI<NexusEndpoint>(route, {
      request,
      options: {
        method: 'DELETE',
      },
      params: { version },
    })) ?? {};
  return endpoint;
};
