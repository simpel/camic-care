import { auth, DEV_MAGIC_LINK_HEADER } from "./apps/web/lib/auth";

async function run() {
  console.log("Start");
  try {
    const res = await auth.api.signInMagicLink({
      body: { email: "dev-user@local.test" },
      headers: new Headers({ [DEV_MAGIC_LINK_HEADER]: "1" }),
    });
    console.log("Res:", res);
    console.log("Token:", globalThis.__devMagicLinkToken);
  } catch (e) {
    console.error("Error:", e);
  }
}
run();
