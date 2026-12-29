// src/utils/authErrors.ts
//
// Friendly messages for every auth failure mode. Used by LoginScreen,
// RegisterScreen, VerifyOTPScreen, and ResetPasswordScreen so the same
// status always produces the same copy across the app.

import { AxiosError } from "axios";

type Context =
  | "login"
  | "otp_request"
  | "otp_verify"
  | "register"
  | "password_reset";

export const friendlyAuthError = (
  error: any,
  context: Context = "login",
): string => {
  // 1. Server message wins if it's specific enough
  const serverMessage = error?.response?.data?.message;
  const status = error?.response?.status;

  // If Laravel returned validation errors, join them
  const validationErrors = error?.response?.data?.errors;
  if (status === 422 && validationErrors) {
    const first = Object.values(validationErrors)
      .flat()
      .filter((v): v is string => typeof v === "string")[0];
    if (first) return first;
  }

  // 2. If the server sent a real message (not "Server Error"), use it
  if (
    typeof serverMessage === "string" &&
    serverMessage.trim() &&
    serverMessage !== "Server Error"
  ) {
    return serverMessage;
  }

  // 3. Network / timeout / no response
  if (!error?.response) {
    if (error?.code === "ECONNABORTED") {
      return "The request timed out. Check your connection and try again.";
    }
    if (error?.message === "Network Error") {
      return "Can't reach the server. Check your internet connection.";
    }
    return "Something went wrong. Please try again.";
  }

  // 4. Map by status + context
  switch (status) {
    case 401:
      return context === "login"
        ? "Wrong email or password. Please double-check and try again."
        : "Your session has expired. Please sign in again.";

    case 403:
      // Backend already sends specific copy for these; if we got here
      // the response body was empty, so fall back to a safe generic.
      return context === "login"
        ? "This account can't sign in here. Please contact the barangay office."
        : "You don't have permission to do that.";

    case 404:
      if (context === "otp_request" || context === "password_reset") {
        return "No account found with that email.";
      }
      if (context === "otp_verify") {
        return "That login session has expired. Please start over.";
      }
      return "We couldn't find what you were looking for.";

    case 410:
      return "That link or code has expired. Please request a new one.";

    case 422:
      return "Please check the information you entered and try again.";

    case 429:
      return "Too many attempts. Please wait a minute and try again.";

    case 500:
    case 502:
    case 503:
    case 504:
      return "The server is having trouble right now. Please try again in a moment.";

    default:
      return "Something went wrong. Please try again.";
  }
};

/** Convenience: pull the axios error status without crashing. */
export const getErrorStatus = (error: any): number | undefined =>
  error?.response?.status;

/** Convenience: true if the error was a network/timeout, not a server reply. */
export const isNetworkError = (error: any): boolean =>
  !error?.response &&
  (error?.message === "Network Error" || error?.code === "ECONNABORTED");