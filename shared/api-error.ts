/** Error codes and HTTP statuses from docs/API.md. The UI translates codes; responses never echo values. */
export const API_ERROR_STATUS = {
  INVALID_REQUEST: 400,
  INVALID_CREDENTIALS: 401,
  SESSION_REQUIRED: 401,
  ORIGIN_REJECTED: 403,
  SUSPENDED: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  REVISION_CONFLICT: 409,
  INVALID_STATE: 409,
  TOO_LARGE: 413,
  UNSUPPORTED_MEDIA: 415,
  INVALID_FIELD: 422,
  CONSENT_REQUIRED: 422,
  RATE_LIMITED: 429,
  TEMPORARILY_UNAVAILABLE: 503,
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_STATUS;

export type ApiErrorBody = {
  error: { code: ApiErrorCode; field?: string };
};
