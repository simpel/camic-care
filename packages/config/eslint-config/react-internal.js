import pluginReactHooks from "eslint-plugin-react-hooks";
import pluginReact from "eslint-plugin-react";
import globals from "globals";
import { config as baseConfig } from "./base.js";

/**
 * A custom ESLint configuration for libraries that use React.
 *
 * @type {import("eslint").Linter.Config[]} */
export const config = [
  // `baseConfig` already includes js.configs.recommended, eslintConfigPrettier
  // and tseslint.configs.recommended. Re-spreading them here didn't just
  // duplicate work — tseslint's recommended set turns
  // `@typescript-eslint/no-unused-vars` back on, silently undoing the `off` that
  // base.js sets deliberately so `unused-imports/no-unused-vars` can own the
  // rule with its `^_` ignore patterns. The result was every intentionally
  // underscore-prefixed variable being reported by a rule nobody configured.
  ...baseConfig,
  pluginReact.configs.flat.recommended,
  {
    languageOptions: {
      ...pluginReact.configs.flat.recommended.languageOptions,
      globals: {
        ...globals.serviceworker,
        ...globals.browser,
      },
    },
  },
  {
    plugins: {
      "react-hooks": pluginReactHooks,
    },
    settings: { react: { version: "detect" } },
    rules: {
      // See next.js for why this isn't v7's `recommended`.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // React scope no longer necessary with new JSX transform.
      "react/react-in-jsx-scope": "off",
      // Props are typed by TypeScript here. `react/prop-types` exists to check
      // runtime PropTypes declarations, which this codebase doesn't use and
      // shouldn't — leaving it on produced 18 warnings demanding a second,
      // weaker declaration of types the compiler already enforces.
      "react/prop-types": "off",
    },
  },
];
