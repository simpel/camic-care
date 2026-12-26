// Production on Coolify. Change it here, merge to main, then run the
// "Infra" workflow. See ../README.md.

/** Written to Coolify by an apply. */
export const app = {
  git_branch: "main",
  build_pack: "dockerfile",
  base_directory: "/",
  dockerfile_location: "/Dockerfile",
  ports_exposes: "3000",
  health_check_enabled: true,
  health_check_path: "/api/health",
};

/** Reported if set, never written. The pre-deployment command runs in the old
 * container, with the old migrations; docker-entrypoint.sh migrates instead. */
export const mustBeEmpty = ["pre_deployment_command"];

export const scheduledTasks = [
  {
    name: "crons",
    command: "node apps/web/scripts/run-crons.mjs",
    frequency: "*/5 * * * *",
    timeout: 900,
    // Off until cutover: it sends real email, also from a copy of production.
    // Turn it on here, not only in Coolify, or the next apply turns it off.
    enabled: false,
  },
];

/** Names only. Values are entered in Coolify and never reach this repo. */
export const env = {
  build: {
    required: ["NEXT_PUBLIC_APP_URL"],
    optional: ["NEXT_PUBLIC_APP_NAME", "NEXT_PUBLIC_SENTRY_DSN", "SENTRY_AUTH_TOKEN"],
  },
  runtime: {
    required: [
      "DATABASE_URL",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "REPORT_UNSUBSCRIBE_SECRET",
      "CRON_SECRET",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "RESEND_API_KEY",
      "EMAIL_FROM_NAME",
      "EMAIL_FROM_ADDRESS",
      "AI_GATEWAY_API_KEY",
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
    ],
    optional: ["SENTRY_DSN", "AUTH_TRUSTED_ORIGINS", "MCP_SESSION_IDLE_MINUTES", "EVAL_USER_ID"],
  },
  // A non-production VERCEL_ENV lets anyone sign in as any seeded user.
  forbidden: ["VERCEL", "VERCEL_ENV", "VERCEL_URL"],
};
