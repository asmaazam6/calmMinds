import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function handleAuthError(error: any, defaultMessage: string = "An unexpected error occurred."): string {
  // Always log the actual raw error to the console for the developer
  console.error("[Auth Error]:", error);

  const message = error?.message?.toLowerCase() || "";

  if (message.includes("error sending confirmation email") || message.includes("smtp")) {
    return "There is currently an issue with our email system. Please try again later.";
  }
  if (message.includes("rate limit")) {
    return "You've made too many requests. Please wait a few minutes before trying again.";
  }
  if (message.includes("invalid login credentials")) {
    return "The email or password you entered is incorrect.";
  }
  if (message.includes("user already registered")) {
    return "An account with this email address already exists.";
  }
  if (message.includes("password should be at least")) {
    return "Your password is too weak. Please use a stronger password.";
  }

  // If we don't recognize it, show a generic message to the user, not the raw error
  return defaultMessage;
}
