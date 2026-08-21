import { describe, expect, it } from 'vitest';

import { AppError, authorizationError, notFoundError, validationError } from '../app-error';

describe('AppError', () => {
  it('maps categories to HTTP status codes', () => {
    expect(authorizationError('nope').httpStatus).toBe(403);
    expect(notFoundError('gone').httpStatus).toBe(404);
    expect(validationError('bad').httpStatus).toBe(400);
  });

  it('never exposes details, cause, or the internal message to a client', () => {
    const error = new AppError('NOT_FOUND', 'membership 42 missing in org acme', {
      code: 'membership.not_found',
      userMessage: 'We could not find that member.',
      details: { organizationId: 'org_acme', secretish: 'do-not-leak' },
      cause: new Error('firestore: NOT_FOUND projects/x/databases/(default)'),
    });

    const published = JSON.stringify(error.toPublicJSON());

    expect(published).not.toContain('do-not-leak');
    expect(published).not.toContain('org_acme');
    expect(published).not.toContain('firestore');
    expect(published).not.toContain('membership 42');
    expect(error.toPublicJSON()).toEqual({
      error: {
        category: 'NOT_FOUND',
        code: 'membership.not_found',
        message: 'We could not find that member.',
      },
    });
  });

  it('falls back to a safe default user message', () => {
    expect(new AppError('INTERNAL_ERROR', 'stack overflow in parser').userMessage).toBe(
      'Something went wrong on our side.',
    );
  });

  it('wraps unknown throwables as INTERNAL_ERROR rather than guessing', () => {
    const wrapped = AppError.from(new TypeError('undefined is not a function'));

    expect(wrapped.category).toBe('INTERNAL_ERROR');
    expect(wrapped.message).toBe('undefined is not a function');
  });

  it('passes an existing AppError through unchanged', () => {
    const original = validationError('email required');

    expect(AppError.from(original)).toBe(original);
  });
});
