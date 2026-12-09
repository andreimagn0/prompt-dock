// Must match PASSWORD_MIN_LENGTH / PASSWORD_MAX_LENGTH in the backend's
// src/app/schemas/user.py, which enforces the same rule.
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

// Same letter-and-number rule as the backend; returns the error to show, or "".
export function passwordError(password: string): string {
  return /[A-Za-z]/.test(password) && /\d/.test(password)
    ? ""
    : "Password must contain at least one letter and one number"
}
