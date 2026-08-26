import { createHash, randomBytes } from 'node:crypto';

/**
 * Invitation tokens.
 *
 * The raw token is returned exactly once, to be placed in the invitation
 * email. Only its hash is persisted, so a database read is not enough to
 * accept someone else's invitation.
 *
 * A plain SHA-256 is correct here, unlike for passwords: the token is 256 bits
 * of CSPRNG output, so there is no dictionary to attack and nothing for a slow
 * KDF to defend against.
 */

const TOKEN_BYTES = 32;

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateInvitationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');

  return { token, tokenHash: hashInvitationToken(token) };
}
