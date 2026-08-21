import { describe, expect, it } from 'vitest';

import { buildHealthReport, SERVICE_NAME } from '../index';

describe('buildHealthReport', () => {
  it('defaults to an ok status and reports the service name', () => {
    const report = buildHealthReport({ version: '0.1.0', uptimeSeconds: 12.7 });

    expect(report).toEqual({
      status: 'ok',
      service: SERVICE_NAME,
      version: '0.1.0',
      uptimeSeconds: 12,
    });
  });

  it('honours an explicit degraded status', () => {
    const report = buildHealthReport({
      version: '0.1.0',
      uptimeSeconds: 1,
      status: 'degraded',
    });

    expect(report.status).toBe('degraded');
  });

  it('never reports negative uptime', () => {
    expect(buildHealthReport({ version: '0.1.0', uptimeSeconds: -5 }).uptimeSeconds).toBe(0);
  });
});
