import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * MILESTONE 21 REQUIRED TESTS (§82): OIDC authentication for the Cloud
 * Tasks push target — valid, expired/invalid-signature, wrong audience,
 * wrong issuer, wrong service account. `google-auth-library`'s
 * `OAuth2Client.verifyIdToken` already performs issuer/audience/
 * signature/expiry verification against Google's real public keys — a
 * live network call this environment cannot make (no GCP credentials,
 * §53). Mocking it here tests this module's own logic (what it does
 * with a verified-or-rejected token), not `google-auth-library` itself.
 */

const verifyIdToken = vi.fn();

vi.mock('google-auth-library', () => ({
  OAuth2Client: vi.fn().mockImplementation(function OAuth2Client(this: { verifyIdToken: typeof verifyIdToken }) {
    this.verifyIdToken = verifyIdToken;
  }),
}));

const { CloudTasksOidcVerificationError, verifyCloudTasksOidcToken } = await import('../verify-cloud-tasks-oidc');

const AUDIENCE = 'https://pulseos-web-xyz.run.app/api/workers/agent-jobs';
const SERVICE_ACCOUNT = 'cloud-tasks-invoker@my-project.iam.gserviceaccount.com';

describe('verifyCloudTasksOidcToken (Milestone 21)', () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
  });

  it('accepts a token whose verified payload matches the expected service account', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({ email: SERVICE_ACCOUNT, email_verified: true }),
    });

    await expect(
      verifyCloudTasksOidcToken({
        idToken: 'valid-token',
        audience: AUDIENCE,
        expectedServiceAccountEmail: SERVICE_ACCOUNT,
      }),
    ).resolves.toBeUndefined();

    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: 'valid-token', audience: AUDIENCE });
  });

  it("rejects when the underlying library rejects — expired, wrong audience, or wrong issuer all surface as a verification failure from Google's own check", async () => {
    verifyIdToken.mockRejectedValue(
      new Error('Token used too late, expiry: 1700000000 (Google audience check failed)'),
    );

    await expect(
      verifyCloudTasksOidcToken({
        idToken: 'expired-token',
        audience: AUDIENCE,
        expectedServiceAccountEmail: SERVICE_ACCOUNT,
      }),
    ).rejects.toBeInstanceOf(CloudTasksOidcVerificationError);
  });

  it('rejects a verified token signed by the wrong service account', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({ email: 'someone-else@another-project.iam.gserviceaccount.com', email_verified: true }),
    });

    await expect(
      verifyCloudTasksOidcToken({
        idToken: 'wrong-account-token',
        audience: AUDIENCE,
        expectedServiceAccountEmail: SERVICE_ACCOUNT,
      }),
    ).rejects.toBeInstanceOf(CloudTasksOidcVerificationError);
  });

  it('rejects a verified token whose email is not confirmed verified', async () => {
    verifyIdToken.mockResolvedValue({
      getPayload: () => ({ email: SERVICE_ACCOUNT, email_verified: false }),
    });

    await expect(
      verifyCloudTasksOidcToken({
        idToken: 'unverified-email-token',
        audience: AUDIENCE,
        expectedServiceAccountEmail: SERVICE_ACCOUNT,
      }),
    ).rejects.toBeInstanceOf(CloudTasksOidcVerificationError);
  });

  it('rejects a token with no usable payload', async () => {
    verifyIdToken.mockResolvedValue({ getPayload: () => undefined });

    await expect(
      verifyCloudTasksOidcToken({
        idToken: 'empty-payload-token',
        audience: AUDIENCE,
        expectedServiceAccountEmail: SERVICE_ACCOUNT,
      }),
    ).rejects.toBeInstanceOf(CloudTasksOidcVerificationError);
  });
});
