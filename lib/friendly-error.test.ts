import { describe, expect, it } from "vitest";
import { friendlyError, GENERIC_ERROR_TEXT } from "./friendly-error";

describe("the default", () => {
  it("is generic for an unrecognised code", () => {
    expect(friendlyError({ code: "SOMETHING_WEIRD", message: "kaboom" }).text).toBe(
      GENERIC_ERROR_TEXT,
    );
  });

  it("is generic for a bare Error", () => {
    expect(friendlyError(new Error("TypeError: undefined is not a function")).text).toBe(
      GENERIC_ERROR_TEXT,
    );
  });

  it("is generic for a model call failure, without promising it is temporary", () => {
    const result = friendlyError({ code: "MODEL_CALL_FAILED", message: "gateway said no" });
    expect(result.text).toBe(GENERIC_ERROR_TEXT);
    expect(result.text).not.toMatch(/temporar/i);
  });

  it("is generic for null, undefined and nonsense", () => {
    expect(friendlyError(undefined).text).toBe(GENERIC_ERROR_TEXT);
    expect(friendlyError(null).text).toBe(GENERIC_ERROR_TEXT);
    expect(friendlyError(42).text).toBe(GENERIC_ERROR_TEXT);
    expect(friendlyError({}).text).toBe(GENERIC_ERROR_TEXT);
  });
});

describe("never leaks the underlying detail into what the user reads", () => {
  // The point of the feature: a stranger should not be shown provider
  // internals, stack traces, or billing state.
  const leaky = [
    "AI Gateway requires a valid credit card on file to service requests",
    "customer_verification_required",
    "TypeError: Cannot read properties of undefined (reading 'foo')",
    "ECONNREFUSED 127.0.0.1:2000",
    "Error: connect ETIMEDOUT",
    "ZodError: Expected string, received number",
    "wrun_01M0Z27F39K0Q8NSDY6NPJR06G",
  ];

  for (const message of leaky) {
    it(`hides: ${message.slice(0, 40)}`, () => {
      const result = friendlyError({ code: "MODEL_CALL_FAILED", message });
      expect(result.text).not.toContain(message);
      // …but keeps it for the developer console.
      expect(result.detail).toContain(message);
    });
  }
});

describe("the cases worth telling the user apart", () => {
  it("explains a retired conversation, because retrying cannot fix it", () => {
    const result = friendlyError({ code: "session_not_active", message: "no longer active" });
    expect(result.text).toMatch(/new chat/i);
    expect(result.text).not.toBe(GENERIC_ERROR_TEXT);
  });

  it("matches the retired case however the code is spelled", () => {
    expect(friendlyError({ code: "SESSION_NOT_ACTIVE" }).text).toMatch(/new chat/i);
    expect(friendlyError({ code: "no_active_session" }).text).toMatch(/new chat/i);
  });

  it("asks the user to wait when rate limited", () => {
    const result = friendlyError({ code: "RATE_LIMIT_EXCEEDED", message: "slow down" });
    expect(result.text).toMatch(/moment|wait/i);
  });

  it("recognises a rate limit reported only in the message", () => {
    expect(
      friendlyError({ code: "MODEL_CALL_FAILED", message: "GatewayRateLimitError: rate-limited" })
        .text,
    ).toMatch(/moment|wait/i);
  });
});

describe("detail for the console", () => {
  it("carries both code and message", () => {
    const result = friendlyError({ code: "MODEL_CALL_FAILED", message: "gateway said no" });
    expect(result.detail).toContain("MODEL_CALL_FAILED");
    expect(result.detail).toContain("gateway said no");
  });

  it("is undefined when there was nothing to report", () => {
    expect(friendlyError(undefined).detail).toBeUndefined();
  });
});
