import { NextResponse } from 'next/server';

import { buildHealthReport } from '@pulseos/shared';

/**
 * Container health endpoint (§61).
 *
 * Unauthenticated by design: Cloud Run probes this before any user identity
 * exists. It must therefore expose no tenant, user, or secret data.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const report = buildHealthReport({
    version: process.env.APP_VERSION ?? '0.0.0-dev',
    uptimeSeconds: process.uptime(),
  });

  return NextResponse.json(report, {
    headers: { 'cache-control': 'no-store' },
  });
}
