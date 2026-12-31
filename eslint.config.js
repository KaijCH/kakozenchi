import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // .github/modernize/ belongs to a VS Code extension; Git ignores it too.
  { ignores: ["dist/", "release/", "node_modules/", ".github/modernize/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    languageOptions: { globals: { ...globals.browser, chrome: "readonly" } },
  },
  {
    files: ["public/**/*.js"],
    languageOptions: { globals: globals.browser, sourceType: "script" },
  },
  {
    files: ["vite.config.ts", "scripts/**/*.ts", "tests/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
);
