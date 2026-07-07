import base from "./base.js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...base,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: {
        // Cloudflare Workers / WinterCG globals
        Env: "readonly",
        ExecutionContext: "readonly",
        ExportedHandler: "readonly",
        DurableObject: "readonly",
        DurableObjectState: "readonly",
        Request: "readonly",
        Response: "readonly",
        fetch: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        Headers: "readonly",
        FormData: "readonly",
        Blob: "readonly",
        File: "readonly",
        TextEncoder: "readonly",
        TextDecoder: "readonly",
        ReadableStream: "readonly",
        WritableStream: "readonly",
        TransformStream: "readonly",
        crypto: "readonly",
        caches: "readonly",
      },
    },
  },
];
