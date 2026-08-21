import { describe, expect, it } from 'vitest';

import {
  acceptInvitation,
  createInvitation,
  isInvitationAcceptable,
  revokeInvitation,
} from '../invitation';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const WITHIN_TTL = new Date('2026-01-03T00:00:00.000Z');
const AFTER_TTL = new Date('2026-01-20T00:00:00.000Z');

function pending() {
  return createInvitation({
    id: 'inv_1',
    organizationId: 'org_1',
    email: 'Invitee@Example.com',
    role: 'DEVELOPER',
    tokenHash: 'hash-of-token',
    invitedByUserId: 'user_owner',
    now: NOW,
  });
}

describe('createInvitation', () => {
  it('normalizes the invited email and stores only a token hash', () => {
    const invitation = pending();

    expect(invitation.email).toBe('invitee@example.com');
    expect(invitation.tokenHash).toBe('hash-of-token');
    expect(invitation.status).toBe('PENDING');
    expect(invitation.expiresAt.toISOString()).toBe('2026-01-08T00:00:00.000Z');
  });

  it('requires a token hash', () => {
    expect(() =>
      createInvitation({
        id: 'inv_1',
        organizationId: 'org_1',
        email: 'a@b.com',
        role: 'QA',
        tokenHash: '  ',
        invitedByUserId: 'user_owner',
        now: NOW,
      }),
    ).toThrowError(/token hash/i);
  });
});

describe('acceptInvitation', () => {
  it('accepts a pending invitation for the invited address', () => {
    const accepted = acceptInvitation(pending(), {
      userId: 'user_2',
      userEmail: 'invitee@example.com',
      now: WITHIN_TTL,
    });

    expect(accepted.status).toBe('ACCEPTED');
    expect(accepted.acceptedByUserId).toBe('user_2');
    expect(accepted.acceptedAt).toBe(WITHIN_TTL);
  });

  it('refuses a different account, so a leaked link is not enough to join', () => {
    expect(() =>
      acceptInvitation(pending(), {
        userId: 'user_attacker',
        userEmail: 'attacker@example.com',
        now: WITHIN_TTL,
      }),
    ).toThrowError(/different address/);
  });

  it('refuses an expired invitation', () => {
    expect(() =>
      acceptInvitation(pending(), {
        userId: 'user_2',
        userEmail: 'invitee@example.com',
        now: AFTER_TTL,
      }),
    ).toThrowError(/expired/);
  });

  it('refuses to be used twice', () => {
    const accepted = acceptInvitation(pending(), {
      userId: 'user_2',
      userEmail: 'invitee@example.com',
      now: WITHIN_TTL,
    });

    expect(() =>
      acceptInvitation(accepted, {
        userId: 'user_3',
        userEmail: 'invitee@example.com',
        now: WITHIN_TTL,
      }),
    ).toThrowError(/already accepted/);
  });

  it('refuses a revoked invitation', () => {
    expect(() =>
      acceptInvitation(revokeInvitation(pending()), {
        userId: 'user_2',
        userEmail: 'invitee@example.com',
        now: WITHIN_TTL,
      }),
    ).toThrowError(/revoked/);
  });
});

describe('isInvitationAcceptable', () => {
  it('is false once expired, without needing a status update', () => {
    expect(isInvitationAcceptable(pending(), WITHIN_TTL)).toBe(true);
    expect(isInvitationAcceptable(pending(), AFTER_TTL)).toBe(false);
  });
});
