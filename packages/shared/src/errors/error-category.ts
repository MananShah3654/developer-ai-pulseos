/**
 * Normalized application error categories (§49).
 *
 * Every error crossing a layer boundary must carry one of these, so that
 * route handlers can map failures to HTTP status codes without inspecting
 * provider-specific exception types.
 */
export const ERROR_CATEGORIES = [
  'AUTHENTICATION_ERROR',
  'AUTHORIZATION_ERROR',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'EXTERNAL_PROVIDER_ERROR',
  'AI_OUTPUT_INVALID',
  'APPROVAL_REQUIRED',
  'INTERNAL_ERROR',
] as const;

export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

/** HTTP status for each category. Route handlers should not hand-roll this. */
const HTTP_STATUS_BY_CATEGORY: Record<ErrorCategory, number> = {
  AUTHENTICATION_ERROR: 401,
  AUTHORIZATION_ERROR: 403,
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  EXTERNAL_PROVIDER_ERROR: 502,
  AI_OUTPUT_INVALID: 502,
  APPROVAL_REQUIRED: 403,
  INTERNAL_ERROR: 500,
};

export function httpStatusForCategory(category: ErrorCategory): number {
  return HTTP_STATUS_BY_CATEGORY[category];
}
