/**
 * @pulseos/shared
 *
 * Cross-cutting primitives with no dependencies of their own.
 *
 * Milestone 0 keeps this deliberately tiny: it exists so that one real
 * cross-package import exercises workspace resolution, typecheck, test,
 * and build end to end.
 */

export const APP_NAME = 'PulseOS';
export const SERVICE_NAME = 'pulseos-web';

export type HealthStatus = 'ok' | 'degraded';

export interface HealthReport {
  status: HealthStatus;
  service: string;
  version: string;
  uptimeSeconds: number;
}

export interface BuildHealthReportInput {
  version: string;
  uptimeSeconds: number;
  status?: HealthStatus;
}

/**
 * Builds the payload served by the container health endpoint (§61).
 *
 * Contains no tenant, user, or secret data — the endpoint is unauthenticated
 * because Cloud Run probes it before any identity exists.
 */
export function buildHealthReport({
  version,
  uptimeSeconds,
  status = 'ok',
}: BuildHealthReportInput): HealthReport {
  return {
    status,
    service: SERVICE_NAME,
    version,
    uptimeSeconds: Math.max(0, Math.floor(uptimeSeconds)),
  };
}
