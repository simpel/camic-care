import { switchDevUserAction } from "./apps/web/src/components/dev-actions";

async function run() {
  const res = await switchDevUserAction("dev-seed-admin");
  console.log(res);
}
run();
