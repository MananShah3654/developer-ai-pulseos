import { OAuth2Client } from 'google-auth-library';

/**
 * Verifies the OIDC token Cloud Tasks signs its push request with (§82,
 * Milestone 21) — real code, unverified live, the same caveat every
 * other real adapter in this codebase carries (§53): no GCP credentials
 * are configured in this environment, so this path has never run
 * against a real Cloud Tasks push. Validates issuer, audience,
 * signature and expiry via Google's own public keys (`OAuth2Client`
 * fetches and caches them), then checks the token's own `email` claim
 * against the configured service account — the identity Cloud Tasks
 * was told to sign as (`CloudTasksQueueProvider`'s own
 * `serviceAccountEmail` config).
 */
export interface VerifyCloudTasksOidcTokenInput {
  readonly idToken: string;
  /** The worker URL Cloud Tasks was configured to push to — the token's `aud` claim must match this exactly. */
  readonly audience: string;
  /** The service account Cloud Tasks was configured to sign as — the token's `email` claim must match this exactly. */
  readonly expectedServiceAccountEmail: string;
}

export class CloudTasksOidcVerificationError extends Error {}

const client = new OAuth2Client();

export async function verifyCloudTasksOidcToken(input: VerifyCloudTasksOidcTokenInput): Promise<void> {
  let ticket;

  try {
    ticket = await client.verifyIdToken({ idToken: input.idToken, audience: input.audience });
  } catch (cause) {
    throw new CloudTasksOidcVerificationError('OIDC token failed verification', { cause });
  }

  const payload = ticket.getPayload();
  if (payload === undefined) {
    throw new CloudTasksOidcVerificationError('OIDC token carried no payload');
  }

  if (payload.email !== input.expectedServiceAccountEmail || payload.email_verified !== true) {
    throw new CloudTasksOidcVerificationError(
      `OIDC token service account "${payload.email ?? 'unknown'}" does not match the configured worker identity`,
    );
  }
}
