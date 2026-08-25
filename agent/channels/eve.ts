import { eveChannel } from "eve/channels/eve";
import { localDev, none, vercelOidc } from "eve/channels/auth";

export default eveChannel({
  auth: [
    // Lets the eve TUI, the eval runner, and Vercel-to-Vercel callers reach the
    // deployed agent with an OIDC bearer token.
    vercelOidc(),
    // Open on localhost for `eve dev` and the REPL; authenticates nothing in a
    // deployment, since it keys off the dev server rather than the request.
    localDev(),
    // Anonymous browser access, so the deployed chat UI works.
    //
    // This is deliberately NOT a production auth policy. The only thing keeping
    // this deployment private is Vercel Deployment Protection — if that is off,
    // anyone with the URL can drive the agent and spend model tokens. Before
    // this faces real students, replace `none()` with a real provider
    // (Auth.js, Clerk, or an `httpBasic` shared credential for a quick gate).
    //
    // `none()` accepts every request and halts the walk, so it must stay last.
    none(),
  ],
});
