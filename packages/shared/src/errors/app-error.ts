import { type ErrorCategory, httpStatusForCategory } from './error-category';

export interface AppErrorOptions {
  /** Machine-readable discriminator, e.g. `membership.not_found`. */
  code?: string;
  /**
   * Message safe to show a user (§49). Must never contain provider stack
   * traces, secrets, or the existence of another tenant's data.
   */
  userMessage?: string;
  /** Structured context for logs. Never serialized to a client response. */
  details?: Record<string, unknown>;
  cause?: unknown;
}

const DEFAULT_USER_MESSAGE: Record<ErrorCategory, string> = {
  AUTHENTICATION_ERROR: 'You need to sign in to continue.',
  AUTHORIZATION_ERROR: 'You do not have access to this.',
  VALIDATION_ERROR: 'Some of the information provided is not valid.',
  NOT_FOUND: 'We could not find what you were looking for.',
  CONFLICT: 'That change conflicts with the current state.',
  RATE_LIMITED: 'Too many requests. Please try again shortly.',
  EXTERNAL_PROVIDER_ERROR: 'An external service could not complete the request.',
  AI_OUTPUT_INVALID: 'The assistant returned a response we could not use.',
  APPROVAL_REQUIRED: 'This action needs approval before it can run.',
  INTERNAL_ERROR: 'Something went wrong on our side.',
};

/**
 * The only error type application code should throw across a layer boundary.
 *
 * `message` is for logs and may be specific. `userMessage` is what a client
 * is allowed to see — the split is what keeps provider internals out of
 * responses (§49).
 */
export class AppError extends Error {
  readonly category: ErrorCategory;
  readonly code: string | undefined;
  readonly userMessage: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(category: ErrorCategory, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'AppError';
    this.category = category;
    this.code = options.code;
    this.userMessage = options.userMessage ?? DEFAULT_USER_MESSAGE[category];
    this.details = options.details;
  }

  get httpStatus(): number {
    return httpStatusForCategory(this.category);
  }

  /** The only shape allowed to reach a client. Excludes details and cause. */
  toPublicJSON(): { error: { category: ErrorCategory; code?: string; message: string } } {
    return {
      error: {
        category: this.category,
        ...(this.code === undefined ? {} : { code: this.code }),
        message: this.userMessage,
      },
    };
  }

  static isAppError(value: unknown): value is AppError {
    return value instanceof AppError;
  }

  /**
   * Wraps an unknown throwable. Unrecognized failures become INTERNAL_ERROR
   * so that nothing accidental is exposed with a friendlier category.
   */
  static from(value: unknown): AppError {
    if (AppError.isAppError(value)) return value;

    const message = value instanceof Error ? value.message : String(value);
    return new AppError('INTERNAL_ERROR', message, { cause: value });
  }
}

export const authenticationError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('AUTHENTICATION_ERROR', message, options);

export const authorizationError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('AUTHORIZATION_ERROR', message, options);

export const validationError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('VALIDATION_ERROR', message, options);

export const notFoundError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('NOT_FOUND', message, options);

export const conflictError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('CONFLICT', message, options);

export const rateLimitedError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('RATE_LIMITED', message, options);

/** A Jira/GitHub/AI provider call failed or returned something unusable (§49). */
export const externalProviderError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('EXTERNAL_PROVIDER_ERROR', message, options);

/** The model's output did not validate against its Zod schema (§20, §49). */
export const aiOutputInvalidError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('AI_OUTPUT_INVALID', message, options);

/** An action was classified REQUIRES_APPROVAL and cannot execute directly (§22, §49). */
export const approvalRequiredError = (message: string, options?: AppErrorOptions): AppError =>
  new AppError('APPROVAL_REQUIRED', message, options);
