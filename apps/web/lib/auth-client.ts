import { createAuthClient } from "better-auth/client";
import { anonymousClient, magicLinkClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  // No baseURL: default to the current origin so auth calls are always
  // same-origin — on production, preview, and branch deployments alike.
  // Hardcoding it (e.g. to the apex domain) makes every call cross-origin on
  // any other host, which fails CORS on the credentialed session endpoints.
  plugins: [magicLinkClient(), anonymousClient()],
});
