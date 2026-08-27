import { google } from "@ai-sdk/google";
import { defineAgent } from "eve";

export default defineAgent({
  // Called directly rather than through the Vercel AI Gateway, so the only
  // credential needed is GOOGLE_GENERATIVE_AI_API_KEY in .env.local — the
  // name the AI SDK's Google provider reads by default. This avoids the
  // gateway's short-lived VERCEL_OIDC_TOKEN and its billing requirement.
  //
  // Direct provider ids use the provider's native format: "gemini-2.5-pro"
  // here, where the gateway equivalent would be "google/gemini-3.1-flash-lite".
  model: google("gemini-3.1-flash-lite"),
});
