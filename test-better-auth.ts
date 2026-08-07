import { betterAuth } from "better-auth";
import { magicLink } from "better-auth/plugins";

const auth = betterAuth({
  plugins: [magicLink()]
});

auth.api.signInMagicLink({
  body: { email: "test@test.com" },
  headers: new Headers()
});
