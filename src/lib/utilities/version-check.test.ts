import { describe, expect, it } from 'vitest';

import {
  CLOUD_SERVER_VERSION,
  meetsMinimumVersion,
  serverMeetsMinimumVersion,
} from './version-check';

describe('meetsMinimumVersion', () => {
  it('should return true when current version is equal to or higher than minimum', () => {
    expect(meetsMinimumVersion('1.20.0', '1.20.0')).toBe(true);
    expect(meetsMinimumVersion('1.20.1', '1.20.2')).toBe(true);
    expect(meetsMinimumVersion('1.20.5', '1.21')).toBe(true);
    expect(meetsMinimumVersion('1.20.5', '2')).toBe(true);
    expect(meetsMinimumVersion('1.20', '1.20')).toBe(true);
    expect(meetsMinimumVersion('1', '1')).toBe(true);
    expect(meetsMinimumVersion('1', '2')).toBe(true);
    expect(meetsMinimumVersion('1', '1.20')).toBe(true);
    expect(meetsMinimumVersion('1.01.1', '1.01.1')).toBe(true);
    expect(meetsMinimumVersion('1.01.1', '2.01.1')).toBe(true);
    expect(meetsMinimumVersion('1.01.1', '1.02.1')).toBe(true);
    expect(meetsMinimumVersion('1.01.1', '1.01.2')).toBe(true);
    expect(meetsMinimumVersion('1.01', '1.02')).toBe(true);
  });

  it('should return true when the minimum omits a segment the current version has as zero', () => {
    expect(meetsMinimumVersion('1.21', '1.21.0')).toBe(true);
    expect(meetsMinimumVersion('1', '1.0')).toBe(true);
    expect(meetsMinimumVersion('1', '1.0.0')).toBe(true);
  });

  it('should return true when current release candidate version is equal to or higher than minimum', () => {
    expect(meetsMinimumVersion('1.23', '1.23.0-rc.19')).toBe(true);
  });

  it('should return false when current version is less than minimum', () => {
    expect(meetsMinimumVersion('1.20.1', '1.20.0')).toBe(false);
    expect(meetsMinimumVersion('1.20.0', '1.19.0')).toBe(false);
    expect(meetsMinimumVersion('1.20.0', '1.19.5')).toBe(false);
    expect(meetsMinimumVersion('1.20', '1.19.5')).toBe(false);
    expect(meetsMinimumVersion('1.20', '1.19')).toBe(false);
    expect(meetsMinimumVersion('2', '1')).toBe(false);
    expect(meetsMinimumVersion('1.20.0', '1.20')).toBe(false);
    expect(meetsMinimumVersion('2.01.1', '1.01.1')).toBe(false);
    expect(meetsMinimumVersion('1.02.1', '1.01.1')).toBe(false);
    expect(meetsMinimumVersion('1.01.2', '1.01.1')).toBe(false);
    expect(meetsMinimumVersion('1.02', '1.01')).toBe(false);
  });

  it('should return false when either version is missing', () => {
    expect(meetsMinimumVersion('1.20.0', '')).toBe(false);
    expect(meetsMinimumVersion('', '1.30')).toBe(false);
    expect(meetsMinimumVersion(undefined, '1.01.1')).toBe(false);
    expect(meetsMinimumVersion('1.01.1', undefined)).toBe(false);
    expect(meetsMinimumVersion(undefined, undefined)).toBe(false);
  });

  it('should only accept versions strictly above the previous release at the next-version boundary', () => {
    expect(meetsMinimumVersion('1.18.1', '1.18.0')).toBe(false);
    expect(meetsMinimumVersion('1.18.1', '1.18')).toBe(false);
    expect(meetsMinimumVersion('1.18.1', '1.18.1')).toBe(true);
    expect(meetsMinimumVersion('1.18.1', '1.19')).toBe(true);
    expect(meetsMinimumVersion('1.20', '1.19.3')).toBe(false);
    expect(meetsMinimumVersion('1.20', '1.20')).toBe(true);
    expect(meetsMinimumVersion('1.20', '1.20.0')).toBe(true);
    expect(meetsMinimumVersion('2.23', '2.22.9')).toBe(false);
    expect(meetsMinimumVersion('2.23', '2.23.0')).toBe(true);
  });

  it('should treat a prerelease as meeting a minimum that omits the patch', () => {
    expect(meetsMinimumVersion('1.21', '1.21.0-rc.2')).toBe(true);
    expect(meetsMinimumVersion('1.21', '1.20.0-rc.2')).toBe(false);
  });

  it('should return false when either version is not numeric', () => {
    expect(meetsMinimumVersion('xxx', '1.01.1')).toBe(false);
    expect(meetsMinimumVersion('1.01.1', 'xxx')).toBe(false);
    expect(meetsMinimumVersion('v1.9.1', '1.9.1')).toBe(false);
    expect(meetsMinimumVersion('1.9.1', 'v1.9.1')).toBe(false);
  });
});

describe('serverMeetsMinimumVersion', () => {
  it('should compare known server versions against the minimum', () => {
    expect(serverMeetsMinimumVersion('1.20', '1.20.0')).toBe(true);
    expect(serverMeetsMinimumVersion('1.20', '1.29.1')).toBe(true);
    expect(serverMeetsMinimumVersion('1.20', '1.19.3')).toBe(false);
    expect(serverMeetsMinimumVersion('1.30.0', '1.29.9')).toBe(false);
  });

  it('should treat "cloud" as meeting any minimum version', () => {
    expect(serverMeetsMinimumVersion('1.23.0', CLOUD_SERVER_VERSION)).toBe(
      true,
    );
    expect(serverMeetsMinimumVersion('99', CLOUD_SERVER_VERSION)).toBe(true);
  });

  it('should treat an unknown server version as not meeting the minimum', () => {
    expect(serverMeetsMinimumVersion('1.30.0', undefined)).toBe(false);
    expect(serverMeetsMinimumVersion('1.30.0', '')).toBe(false);
  });
});

describe('meetsMinimumVersion with the cloud server version', () => {
  it('should not treat "cloud" as a version', () => {
    expect(meetsMinimumVersion('1.23.0', CLOUD_SERVER_VERSION)).toBe(false);
  });
});
