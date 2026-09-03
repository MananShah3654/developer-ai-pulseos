import { verifySlackWebhookSignature } from '@pulseos/integrations-slack';
import { authorizationError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

import { withErrorHandling } from '@/server/api-error';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SlackEventPayload {
  readonly type: string;
  readonly challenge?: string;
}

/**
 * Slack's Events API delivery target (§79, Milestone 18).
 *
 * Signature verification happens against the raw body, same reasoning
 * `webhooks/github` documents. `url_verification` is Slack's real,
 * required handshake when registering this URL — answered for real, no
 * external system needed. Everything else is acknowledged (200) but not
 * processed further this pass: incremental event-driven sync is a real,
 * scoped follow-up (§79's own "Explicitly not done" — `syncKnowledgeScope`
 * is callable on demand today, not wired to push events yet).
 */
export const POST = withErrorHandling(async (request: Request) => {
  const rawBody = await request.text();
  const timestampHeader = request.headers.get('x-slack-request-timestamp');
  const signatureHeader = request.headers.get('x-slack-signature');
  const secret = process.env['SLACK_SIGNING_SECRET'];

  if (secret === undefined || secret.length === 0) {
    throw authorizationError('Slack signing secret is not configured', {
      code: 'slack.webhook_not_configured',
    });
  }

  if (
    timestampHeader === null ||
    signatureHeader === null ||
    !verifySlackWebhookSignature(secret, timestampHeader, rawBody, signatureHeader)
  ) {
    throw authorizationError('Invalid Slack webhook signature', {
      code: 'slack.webhook_signature_invalid',
    });
  }

  const payload = JSON.parse(rawBody) as SlackEventPayload;

  if (payload.type === 'url_verification' && payload.challenge !== undefined) {
    return NextResponse.json({ challenge: payload.challenge });
  }

  return NextResponse.json({ acknowledged: true });
});
