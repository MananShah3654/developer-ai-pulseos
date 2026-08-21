import { validationError } from '@pulseos/shared';

/** Shared primitive checks used by entity factories. Pure, no I/O. */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function assertValidEmail(value: string, field = 'email'): string {
  const email = normalizeEmail(value);

  if (email.length === 0 || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw validationError(`Invalid ${field}: ${JSON.stringify(value)}`, {
      code: 'validation.email_invalid',
      userMessage: 'Enter a valid email address.',
    });
  }

  return email;
}

export function assertNonEmptyString(
  value: string,
  field: string,
  { min = 1, max = 255 }: { min?: number; max?: number } = {},
): string {
  const trimmed = value.trim();

  if (trimmed.length < min || trimmed.length > max) {
    throw validationError(`Invalid ${field}: expected ${min}-${max} characters`, {
      code: 'validation.length_invalid',
      userMessage: `${field} must be between ${min} and ${max} characters.`,
    });
  }

  return trimmed;
}
