import { describe, expect, it } from 'vitest';

import {
  activateMembership,
  changeMembershipRole,
  createMembership,
  createOwnerMembership,
  suspendMembership,
} from '../membership';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-02-01T00:00:00.000Z');

const owner = createOwnerMembership({
  id: 'mem_owner',
  organizationId: 'org_1',
  userId: 'user_1',
  now: NOW,
});

const developer = createMembership({
  id: 'mem_dev',
  organizationId: 'org_1',
  userId: 'user_2',
  role: 'DEVELOPER',
  now: NOW,
});

describe('membership transitions', () => {
  it('makes the organization creator an active owner', () => {
    expect(owner.role).toBe('OWNER');
    expect(owner.status).toBe('ACTIVE');
  });

  it('refuses to demote the last active owner', () => {
    expect(() => changeMembershipRole(owner, 'DEVELOPER', [owner, developer], LATER)).toThrowError(
      /last active owner/,
    );
  });

  it('refuses to suspend the last active owner', () => {
    expect(() => suspendMembership(owner, [owner, developer], LATER)).toThrowError(
      /last active owner/,
    );
  });

  it('allows demoting an owner once another active owner exists', () => {
    const secondOwner = createMembership({
      id: 'mem_owner_2',
      organizationId: 'org_1',
      userId: 'user_3',
      role: 'OWNER',
      now: NOW,
    });

    const demoted = changeMembershipRole(owner, 'MANAGER', [owner, secondOwner], LATER);

    expect(demoted.role).toBe('MANAGER');
    expect(demoted.updatedAt).toBe(LATER);
  });

  it('does not count a suspended owner as a remaining owner', () => {
    const suspendedOwner = { ...owner, id: 'mem_owner_2', status: 'SUSPENDED' as const };
    const activeOwner = { ...owner, id: 'mem_owner_3' };

    expect(() =>
      changeMembershipRole(activeOwner, 'QA', [activeOwner, suspendedOwner], LATER),
    ).toThrowError(/last active owner/);
  });

  it('suspends and reactivates a non-owner without complaint', () => {
    const suspended = suspendMembership(developer, [owner, developer], LATER);
    expect(suspended.status).toBe('SUSPENDED');

    expect(activateMembership(suspended, LATER).status).toBe('ACTIVE');
  });

  it('treats a no-op transition as a no-op', () => {
    expect(changeMembershipRole(developer, 'DEVELOPER', [owner, developer], LATER)).toBe(developer);
    expect(activateMembership(developer, LATER)).toBe(developer);
  });
});
