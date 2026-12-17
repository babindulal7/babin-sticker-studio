import js from "@eslint/js";
import pluginReact from "eslint-plugin-react";
import pluginReactHooks from "eslint-plugin-react-hooks";
import pluginJsxA11y from "eslint-plugin-jsx-a11y";
import globals from "globals";
import parserBabel from "@babel/eslint-parser";

/** @type {import('eslint').Linter.Config[]} */
export default [
  // Base JS config
  js.configs.recommended,

  // React config (JSX files)
  {
    files: ["**/*.{jsx,js}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parser: parserBabel,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ["@babel/preset-react", ["@babel/preset-env", { targets: { node: "current" } }]],
        },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2024,
        React: "readonly",
        JSX: "readonly",
      },
    },
    settings: {
      react: { version: "19.0" },
    },
    plugins: {
      react: pluginReact,
      "react-hooks": pluginReactHooks,
      "jsx-a11y": pluginJsxA11y,
    },
    rules: {
      // React recommended
      ...pluginReact.configs.recommended.rules,
      ...pluginReact.configs["jsx-runtime"].rules,

      // The automatic JSX runtime does not need React in scope, but many files still import it.
      // Mark it as used when JSX is present so the import is not reported as dead code.
      "react/jsx-uses-react": "error",

      // React Hooks
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",

      // JSX Accessibility - these are errors, so a regression blocks the commit and CI.
      ...pluginJsxA11y.configs.recommended.rules,
      "jsx-a11y/anchor-is-valid": "off",
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/no-noninteractive-element-interactions": [
        "error",
        {
          // onError/onLoad are resource-loading callbacks rather than user interactions.
          // The plugin checks them by default, which flags legitimate image-fallback code
          // (see StickerRender's custom-logo error handler).
          handlers: ["onClick", "onMouseDown", "onMouseUp", "onKeyPress", "onKeyDown", "onKeyUp"],
        },
      ],
      "jsx-a11y/role-has-required-aria-props": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "jsx-a11y/no-autofocus": "error",
      "jsx-a11y/interactive-supports-focus": "error",

      // React - relaxed for now
      "react/no-unescaped-entities": "off",
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",

      // General best practices
      "no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          caughtErrors: "none",
        },
      ],
      "no-console": ["warn", { allow: ["warn", "error", "log"] }],
      "prefer-const": "error",
      "no-var": "error",
      "object-shorthand": "error",

      // The codebase deliberately uses string concatenation and control-character
      // regexes for input validation, so these stylistic rules stay off.
      "prefer-template": "off",
      "prefer-arrow-callback": "off",
      "no-control-regex": "off",

      "no-empty": ["warn", { allowEmptyCatch: true }], // Empty catch blocks are intentional
      "no-useless-assignment": "warn",
      "preserve-caught-error": "off",
    },
  },

  // Electron main process and CommonJS scripts
  {
    files: ["electron/**/*.cjs", "scripts/**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { ...globals.node },
    },
    rules: {
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "no-empty": ["warn", { allowEmptyCatch: true }],
      "prefer-template": "off",
      "no-control-regex": "off",
    },
  },

  // Test files (Vitest/Playwright globals)
  {
    files: ["**/*.test.{js,jsx}", "**/*.spec.{js,jsx}", "tests/**/*.js", "tests-e2e/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        describe: "readonly",
        it: "readonly",
        test: "readonly",
        expect: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
        vi: "readonly",
        page: "readonly",
        browser: "readonly",
        context: "readonly",
      },
    },
    rules: {
      "no-console": "off",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
      "prefer-template": "off",
      "no-control-regex": "off",
    },
  },

  // Config files
  {
    files: ["*.config.{js,mjs,cjs}", "vite.config.js", "playwright.config.js", "scripts/**/*.mjs"],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      "no-console": ["warn", { allow: ["warn", "error", "log"] }],
      "prefer-template": "off",
      "no-control-regex": "off",
    },
  },

  // Ignore patterns
  {
    ignores: [
      "dist/**",
      "release/**",
      "node_modules/**",
      "coverage/**",
      ".husky/**",
      "*.d.ts",
      "*.min.js",
      "public/**",
      "fable-audit/**",
    ],
  },
  // Node scripts (.mjs/.cjs). The Skin capture script also runs code inside the browser page, so it gets browser globals too.
  {
    files: ["**/*.{mjs,cjs}"],
    languageOptions: { globals: { ...globals.node, ...globals.es2024 } },
  },
  {
    files: ["scripts/capture-skin-evidence.mjs"],
    languageOptions: { globals: { ...globals.browser } },
  },
];
