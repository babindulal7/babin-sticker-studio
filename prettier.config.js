/** @type {import('prettier').Config} */
export default {
  printWidth: 120,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  quoteProps: "as-needed",
  trailingComma: "es5",
  bracketSpacing: true,
  arrowParens: "always",
  endOfLine: "lf",
  plugins: [],
  overrides: [
    {
      files: ["*.md"],
      options: { printWidth: 120, proseWrap: "preserve" },
    },
    {
      files: ["*.json", "*.yaml", "*.yml"],
      options: { printWidth: 120, tabWidth: 2 },
    },
  ],
};
