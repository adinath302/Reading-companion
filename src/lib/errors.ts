/**
 * Application error taxonomy.
 *
 * Route handlers throw these and a single helper turns them into responses,
 * so no handler hand-rolls status codes. Every error carries a `userMessage`
 * that is safe to show — or *speak* — to the user, separate from the
 * developer-facing `message` that goes to logs.
 */

export type ErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "rate_limited"
  | "payload_too_large"
  | "unsupported_media_type"
  | "book_not_ready"
  | "no_speech_detected"
  | "provider_failed"
  | "internal";

const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  rate_limited: 429,
  payload_too_large: 413,
  unsupported_media_type: 415,
  book_not_ready: 409,
  no_speech_detected: 422,
  provider_failed: 502,
  internal: 500,
};

/**
 * Spoken-friendly defaults. These reach the user's ears, so they are short,
 * plain, and never mention internals (§23).
 */
const USER_MESSAGE: Record<ErrorCode, string> = {
  unauthorized: "Please sign in to continue.",
  forbidden: "You don't have access to that.",
  not_found: "I couldn't find that.",
  validation_failed: "Something about that request wasn't right.",
  rate_limited: "You're going a little fast. Please wait a moment.",
  payload_too_large: "That file is too large.",
  unsupported_media_type: "That file type isn't supported.",
  book_not_ready: "That book is still being prepared. Please try again shortly.",
  no_speech_detected: "I didn't catch that. Please try again.",
  provider_failed: "I'm having trouble right now. Please try again.",
  internal: "Something went wrong on my side. Please try again.",
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly userMessage: string;
  readonly details?: unknown;

  constructor(
    code: ErrorCode,
    message?: string,
    options?: { userMessage?: string; details?: unknown; cause?: unknown },
  ) {
    super(message ?? code, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.status = STATUS[code];
    this.userMessage = options?.userMessage ?? USER_MESSAGE[code];
    this.details = options?.details;
  }
}

// Convenience constructors — these read better at the call site than
// `new AppError("forbidden", ...)` repeated everywhere.
export const unauthorized = (m?: string) => new AppError("unauthorized", m);
export const forbidden = (m?: string) => new AppError("forbidden", m);
export const notFound = (m?: string) => new AppError("not_found", m);
export const validationFailed = (m?: string, details?: unknown) =>
  new AppError("validation_failed", m, { details });
export const rateLimited = (m?: string) => new AppError("rate_limited", m);
export const payloadTooLarge = (m?: string) =>
  new AppError("payload_too_large", m);
export const unsupportedMediaType = (m?: string) =>
  new AppError("unsupported_media_type", m);
export const bookNotReady = (m?: string) => new AppError("book_not_ready", m);
export const noSpeechDetected = (m?: string) =>
  new AppError("no_speech_detected", m);
export const providerFailed = (m?: string, cause?: unknown) =>
  new AppError("provider_failed", m, { cause });

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}

/** Shape returned to the client for every failed request. */
export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}

export function toApiErrorBody(e: unknown): {
  status: number;
  body: ApiErrorBody;
} {
  if (isAppError(e)) {
    return {
      status: e.status,
      body: {
        error: { code: e.code, message: e.userMessage, details: e.details },
      },
    };
  }
  // Unexpected errors never leak their message — it could contain a
  // connection string or a provider response.
  return {
    status: 500,
    body: { error: { code: "internal", message: USER_MESSAGE.internal } },
  };
}
