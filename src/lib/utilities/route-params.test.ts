import { afterEach, describe, expect, it } from 'vitest';

import { page } from '$app/state';

import { requiredParam } from './route-params';

const params = page.params as Record<string, string | undefined>;
const originalParams = { ...params };

describe('requiredParam', () => {
  afterEach(() => {
    for (const key of Object.keys(params)) delete params[key];
    Object.assign(params, originalParams);
  });

  it('returns the route parameter when it is present', () => {
    params.workflow = 'my-workflow';

    expect(requiredParam('namespace')).toBe('default');
    expect(requiredParam('workflow')).toBe('my-workflow');
  });

  it('throws a descriptive error when the route parameter is missing', () => {
    delete params.workflow;

    expect(() => requiredParam('workflow')).toThrow(
      'Route parameter "workflow" is not available on /namespaces/default/workflows',
    );
  });
});
