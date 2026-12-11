/** Error codes the SDK raises itself (status 0) in addition to the API's codes. */
export const ErrorCodes = {
  invalidRequest: 'invalid_request',
  invalidKey: 'invalid_key',
  planLimit: 'plan_limit',
  secretKeyRequired: 'secret_key_required',
  originNotAllowed: 'origin_not_allowed',
  notFound: 'not_found',
  rateLimited: 'rate_limited',
  monthlyQuotaExceeded: 'monthly_quota_exceeded',
  serverError: 'server_error',
  networkError: 'network_error',
  invalidResponse: 'invalid_response',
  secretKeyNotAllowed: 'secret_key_not_allowed',
  notInitialized: 'not_initialized',
  missingUserId: 'missing_user_id',
  permissionDenied: 'permission_denied',
  locationUnavailable: 'location_unavailable',
  locationSkipped: 'location_skipped',
  cancelled: 'cancelled',
  notLinked: 'not_linked',
  unknown: 'unknown',
} as const;

export const SECRET_KEY_MESSAGE =
  'Secret keys must never ship in apps; use a publishable key (pk_live_…)';

/**
 * The one error type every MapSocket call rejects with.
 *
 * `status` is the HTTP status, or 0 for errors raised on the device (no key, no permission, offline…).
 * `retryAfter` is in seconds (429 `rate_limited`).
 */
export class MapSocketError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter?: number
  ) {
    super(message);
    this.name = 'MapSocketError';
    this.status = status;
    this.code = code;
    if (retryAfter !== undefined) this.retryAfter = retryAfter;
    // Keep `instanceof` working when compiled to ES5 classes.
    Object.setPrototypeOf(this, MapSocketError.prototype);
  }

  /** Whether the call may succeed if retried later (429 rate_limited, 502/503/504, network errors). */
  get isRetryable(): boolean {
    if (this.status === 429) return this.code === ErrorCodes.rateLimited;
    if (this.status === 502 || this.status === 503 || this.status === 504)
      return true;
    return this.status === 0 && this.code === ErrorCodes.networkError;
  }
}

function num(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Turns whatever a native promise rejected with into a `MapSocketError`.
 *
 * The native modules reject with `code` = the MapSocket error code and `userInfo` = `{ status, code, retryAfter }`.
 */
export function toMapSocketError(error: unknown): MapSocketError {
  if (error instanceof MapSocketError) return error;
  if (error && typeof error === 'object') {
    const e = error as {
      code?: unknown;
      message?: unknown;
      userInfo?: unknown;
    };
    const info =
      e.userInfo && typeof e.userInfo === 'object'
        ? (e.userInfo as Record<string, unknown>)
        : {};
    const code =
      (typeof info.code === 'string' && info.code) ||
      (typeof e.code === 'string' && e.code) ||
      ErrorCodes.unknown;
    const message =
      (typeof info.message === 'string' && info.message) ||
      (typeof e.message === 'string' && e.message) ||
      code;
    return new MapSocketError(
      num(info.status) ?? 0,
      code,
      message,
      num(info.retryAfter)
    );
  }
  return new MapSocketError(0, ErrorCodes.unknown, String(error));
}
