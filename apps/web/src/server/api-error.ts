import { AppError } from '@pulseos/shared';
import { NextResponse } from 'next/server';

/**
 * Maps a thrown error onto an HTTP response (§49).
 *
 * Only `AppError.toPublicJSON()` reaches the client: category, an optional
 * code, and a message written to be shown to a person. Details, causes, and
 * stack traces stay server-side.
 *
 * Anything that is not an AppError becomes a generic 500. An unexpected error
 * must never leak its message, because that message may contain a provider
 * response, a query, or a path.
 */
export function toErrorResponse(error: unknown): NextResponse {
  const appError = AppError.from(error);

  if (!AppError.isAppError(error)) {
    // Unexpected: log the real thing server-side, return nothing specific.
    console.error('[api] unhandled error', appError.message, appError.details ?? {});
  }

  return NextResponse.json(appError.toPublicJSON(), { status: appError.httpStatus });
}

/** Wraps a route handler so no unhandled throw escapes as an opaque 500. */
export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<NextResponse>,
): (...args: Args) => Promise<NextResponse> {
  return async (...args: Args) => {
    try {
      return await handler(...args);
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}
