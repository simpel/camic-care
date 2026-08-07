import { switchDevUserAction } from "./src/components/dev-actions.js";

async function run() {
  const res = await switchDevUserAction("dev-seed-admin");
  console.log("Result:", res);
}
run();
