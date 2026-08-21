import { describe, expect, it } from 'vitest';

import { AppError } from '@pulseos/shared';

import { createOrganization, slugify } from '../organization';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('createOrganization', () => {
  it('derives a slug from the name', () => {
    const org = createOrganization({
      id: 'org_1',
      name: '  Acme Rocketry, Inc.  ',
      createdByUserId: 'user_1',
      now: NOW,
    });

    expect(org.name).toBe('Acme Rocketry, Inc.');
    expect(org.slug).toBe('acme-rocketry-inc');
  });

  it('rejects slugs that would shadow a platform route', () => {
    for (const reserved of ['api', 'admin', 'settings', '_next']) {
      expect(() =>
        createOrganization({
          id: 'org_1',
          name: 'Whatever',
          slug: reserved,
          createdByUserId: 'user_1',
          now: NOW,
        }),
      ).toThrowError(AppError);
    }
  });

  it('rejects malformed slugs', () => {
    for (const bad of ['-leading', 'trailing-', 'has space', 'sym$bol', 'a'.repeat(41)]) {
      expect(() =>
        createOrganization({
          id: 'org_1',
          name: 'Whatever',
          slug: bad,
          createdByUserId: 'user_1',
          now: NOW,
        }),
      ).toThrowError(AppError);
    }
  });

  it('canonicalizes an explicitly supplied slug to lowercase', () => {
    const org = createOrganization({
      id: 'org_1',
      name: 'Whatever',
      slug: 'MixedCase',
      createdByUserId: 'user_1',
      now: NOW,
    });

    expect(org.slug).toBe('mixedcase');
  });

  it('rejects a name that is too short', () => {
    expect(() =>
      createOrganization({ id: 'org_1', name: 'x', createdByUserId: 'user_1', now: NOW }),
    ).toThrowError(/Organization name/);
  });
});

describe('slugify', () => {
  it('strips accents and punctuation', () => {
    expect(slugify('Café Münster & Co.')).toBe('cafe-munster-co');
  });

  it('does not leave a trailing hyphen after truncation', () => {
    expect(slugify(`${'a'.repeat(39)} b`)).not.toMatch(/-$/);
  });
});
