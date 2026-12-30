import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

export default function setup(project: TestProject) {
  execFileSync("pnpm", ["--filter", "@camic/db", "deploy:migrations"], {
    env: { ...process.env, DATABASE_URL: project.config.env.DATABASE_URL },
    stdio: ["ignore", "ignore", "inherit"],
  });
}
