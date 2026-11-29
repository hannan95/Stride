/**
 * Module / auth — error codes
 * ---------------------------
 * Server Actions can only return serialisable values, so failures travel as
 * small string codes and the UI owns the wording.
 */
export const AUTH_ERRORS = {
  invalidInput: "INVALID_INPUT",
  invalidCredentials: "INVALID_CREDENTIALS",
  emailTaken: "EMAIL_TAKEN",
  unauthenticated: "UNAUTHENTICATED",
} as const;

export type AuthErrorCode = (typeof AUTH_ERRORS)[keyof typeof AUTH_ERRORS];
