#!/usr/bin/env node
// Pull env vars from the linked Vercel project and distribute the correct
// subset to each package/app that loads its own env files.
//
// One Vercel project ("therapy") owns every variable. Consumers:
//   - apps/web    → needs the full set (Next.js app + API routes + crons)
//   - packages/db → needs only DATABASE_URL (Prisma migrations)
//
// Database settings are never taken from Vercel: both files get the local
// Docker database (`pnpm db:up`), or keep a localhost URL that is already set.
//
// Usage: pnpm env:pull:development | env:pull:preview | env:pull:production
//   (bare `pnpm env:pull` defaults to development)
//   preview is scoped per git branch — the current branch is passed via
//   --git-branch and the pull fails loudly if it can't be determined.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const environment = process.argv[2] || "development";

// The Vercel project is linked at the app that owns vercel.json.
const linkDir = join(repoRoot, "apps", "web");

// Which variables each consumer wants. `null` = the full pulled set.
const targets = [
  { dest: join(repoRoot, "apps", "web", ".env.local"), keys: null },
  {
    dest: join(repoRoot, "packages", "db", ".env"),
    keys: ["DATABASE_URL"],
  },
];

function run(args, opts = {}) {
  try {
    execFileSync("vercel", args, { stdio: "inherit", cwd: linkDir, ...opts });
  } catch {
    console.error(
      `\n✗ \`vercel ${args[0]}\` failed. If this is an auth error, run \`vercel login\` and try again.`,
    );
    process.exit(1);
  }
}

// Preview env vars can be scoped per git branch. Without --git-branch,
// `vercel env pull --environment preview` silently omits every branch-scoped
// var instead of erroring, so always pass the current branch.
function currentGitBranch() {
  try {
    return execFileSync("git", ["branch", "--show-current"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}

// Ensure the project is linked before pulling.
if (!existsSync(join(linkDir, ".vercel", "project.json"))) {
  console.log("No Vercel link found in apps/web — running `vercel link`…");
  run(["link", "--yes"]);
}

// Pull the full env once into a scratch file, then fan out.
const scratch = join(mkdtempSync(join(tmpdir(), "vercel-env-")), "env");
const pullArgs = ["env", "pull", scratch, "--environment", environment, "--yes"];
if (environment === "preview") {
  const branch = currentGitBranch();
  if (!branch) {
    console.error("✗ Could not determine current git branch for a preview pull.");
    process.exit(1);
  }
  pullArgs.push("--git-branch", branch);
}
run(pullArgs);
const pulled = readFileSync(scratch, "utf8");

function filterEnv(contents, keys) {
  if (!keys) return contents;
  const wanted = new Set(keys);
  return (
    contents
      .split("\n")
      .filter((line) => {
        const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=/);
        return m && wanted.has(m[1]);
      })
      .join("\n") + "\n"
  );
}

// A KEY=value line whose value is empty ("" / '' / bare).
function isEmptyValue(line) {
  const m = line.match(/^\s*(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*=(.*)$/);
  if (!m) return false;
  return m[1].trim().replace(/^["']|["']$/g, "") === "";
}

function keyOf(line) {
  const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=/);
  return m ? m[1] : null;
}

// Vercel "Sensitive" env vars (Stripe integration keys, etc.) come back empty
// from `vercel env pull` because they can't be decrypted client-side. Keep any
// non-empty value already present in the destination file instead of clobbering
// a hand-set local secret with "".
function mergePreserving(pulledBody, dest) {
  if (!existsSync(dest)) return pulledBody;
  const existing = new Map();
  for (const line of readFileSync(dest, "utf8").split("\n")) {
    const k = keyOf(line);
    if (k && !isEmptyValue(line)) existing.set(k, line);
  }
  return pulledBody
    .split("\n")
    .map((line) => {
      const k = keyOf(line);
      return k && isEmptyValue(line) && existing.has(k) ? existing.get(k) : line;
    })
    .join("\n");
}

const LOCAL_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/camic";
const DATABASE_KEY = /^(DIRECT_URL|DATABASE_URL\w*|POSTGRES_\w+|PG[A-Z]+)$/;

function withLocalDatabase(contents, dest) {
  const existing = existsSync(dest)
    ? readFileSync(dest, "utf8")
        .split("\n")
        .find((l) => keyOf(l) === "DATABASE_URL" && /@(localhost|127\.0\.0\.1)[:/]/.test(l))
    : undefined;
  const rest = contents.split("\n").filter((l) => !DATABASE_KEY.test(keyOf(l) ?? ""));
  return [existing ?? `DATABASE_URL="${LOCAL_DATABASE_URL}"`, ...rest].join("\n");
}

for (const { dest, keys } of targets) {
  const body =
    `# Generated by \`pnpm env:pull\` (environment: ${environment}).\n` +
    `# Vercel-managed values are refreshed on each pull. Empty "Sensitive"\n` +
    `# vars (e.g. Stripe integration keys) are left untouched if already set.\n` +
    withLocalDatabase(mergePreserving(filterEnv(pulled, keys), dest), dest);
  writeFileSync(dest, body);
  const label = keys ? keys.join(", ") : "all variables";
  console.log(`✓ Wrote ${dest.replace(repoRoot, "")} (${label})`);
}
