/**
 * Turns whatever went wrong into something a student can read.
 *
 * Raw failures from the runtime are written for operators: provider names,
 * billing state, session ids, stack traces. Showing those to someone trying to
 * do their homework is noise at best and alarming at worst. So the default is
 * one plain sentence, and the underlying text is kept only for the console.
 *
 * The exceptions are failures where retrying cannot help, because "please try
 * again" would then be actively bad advice.
 */

export const GENERIC_ERROR_TEXT = "Something went wrong. Please try again.";

const RETIRED_SESSION_TEXT =
  "This conversation has ended and can't be continued. Start a new chat to keep going.";

const RATE_LIMITED_TEXT = "That was a lot at once. Please wait a moment and try again.";

export type FriendlyError = {
  /** Shown to the user. Never contains the underlying detail. */
  readonly text: string;
  /** For `console.error`, never for the page. */
  readonly detail?: string;
};

/** Pull `{ code, message }` out of an Error, a turn.failed payload, or anything else. */
function describe(input: unknown): { code: string; message: string } {
  if (input instanceof Error) {
    return { code: "", message: input.message };
  }

  if (typeof input === "object" && input !== null) {
    const candidate = input as Record<string, unknown>;
    return {
      code: typeof candidate.code === "string" ? candidate.code : "",
      message: typeof candidate.message === "string" ? candidate.message : "",
    };
  }

  return { code: "", message: "" };
}

export function friendlyError(input: unknown): FriendlyError {
  const { code, message } = describe(input);

  const detail = [code, message].filter((part) => part.length > 0).join(": ") || undefined;

  // Normalise before matching. The same failure arrives spelled several ways:
  // the HTTP API uses `session_not_active`, stream events use upper case, and
  // provider errors use names like `GatewayRateLimitError`. Lowercasing and
  // turning separators into spaces lets one pattern cover all of them.
  const haystack = `${code} ${message}`.toLowerCase().replace(/[_-]+/g, " ");

  // Retrying is futile — the session is gone.
  if (
    haystack.includes("session not active") ||
    haystack.includes("no active session") ||
    haystack.includes("session is no longer active")
  ) {
    return { detail, text: RETIRED_SESSION_TEXT };
  }

  // Retrying immediately makes it worse; waiting genuinely helps.
  if (
    haystack.includes("rate limit") ||
    haystack.includes("ratelimit") ||
    haystack.includes("429")
  ) {
    return { detail, text: RATE_LIMITED_TEXT };
  }

  return { detail, text: GENERIC_ERROR_TEXT };
}
