// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/**
 * Under the Sink uses no analytics or telemetry of any kind. These imports are banned everywhere;
 * apps/web/test/noAnalytics.test.ts scans the sources.
 */
export const BANNED_TELEMETRY_IMPORTS = {
  paths: [
    { name: "firebase/analytics", message: "No analytics: Under the Sink collects no usage data." },
    {
      name: "@firebase/analytics",
      message: "No analytics: Under the Sink collects no usage data.",
    },
    {
      name: "firebase/performance",
      message: "No telemetry: Under the Sink collects no usage data.",
    },
    {
      name: "@firebase/performance",
      message: "No telemetry: Under the Sink collects no usage data.",
    },
  ],
  patterns: [
    {
      group: [
        "firebase/analytics/*",
        "@firebase/analytics*",
        "@firebase/performance*",
        "@vercel/analytics*",
        "@vercel/speed-insights*",
        "@sentry/*",
        "@datadog/*",
        "@amplitude/*",
        "@segment/*",
        "@newrelic/*",
        "posthog-js*",
        "mixpanel*",
        "react-ga*",
        "ga-4-react*",
        "logrocket*",
        "@fullstory/*",
        "@bugsnag/*",
        "hotjar*",
        "@hotjar/*",
      ],
      message: "No analytics or telemetry: Under the Sink collects no usage data.",
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "firebase/public/**",
      "android/**/build/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    // Node scripts (seed generator, eval tooling) may use Node globals and print progress.
    files: ["**/*.mjs", "eval/**/*.ts"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", URLSearchParams: "readonly" },
    },
    rules: { "no-console": "off" },
  },
  {
    // Playwright runners: code inside page.evaluate() runs in the browser.
    files: ["tools/**/*.mjs"],
    languageOptions: { globals: { window: "readonly", document: "readonly" } },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-imports": ["error", BANNED_TELEMETRY_IMPORTS],
      // Model and label text must never be rendered as HTML.
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Never render HTML from strings (model or label text could contain markup).",
        },
        {
          selector:
            "AssignmentExpression > MemberExpression[property.name=/^(innerHTML|outerHTML)$/]",
          message: "Never assign innerHTML/outerHTML.",
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: "Never insert HTML from strings.",
        },
      ],
    },
  },
);
