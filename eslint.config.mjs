import { FlatCompat } from "@eslint/eslintrc";
import tseslint from "typescript-eslint";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

// NFL code lives in these folders; everything else in src/ is NBA or shared.
const NFL_FILES = ["src/nfl/**", "src/app/(main)/nfl/**", "src/app/api/nfl/**"];

// Bans static and dynamic imports of the other sport's folders, by alias or relative path.
const banImports = (sport, message) => ({
  "no-restricted-imports": ["error", { patterns: [{ regex: `(^@|/|^\\.\\.?)/${sport}(/|$)`, message }] }],
  "no-restricted-syntax": ["error", { selector: `ImportExpression[source.value=/(^@|\\u002F|^\\.\\.?)\\u002F${sport}(\\u002F|$)/]`, message }],
});

export default tseslint.config(
  { ignores: [".next/**", "node_modules/**", "coverage/**", "ai-service/**", "nfl/**", "next-env.d.ts", "src/components/ui/**", ".claude/**", ".agents/**", ".rederive/**", "test-results/**", "playwright-report/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-properties": ["error", {
        property: "getSession",
        message: "getSession() trusts the cookie without checking it. Use supabase.auth.getUser(), which validates the JWT.",
      }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: NFL_FILES,
    rules: banImports("nfl", "NBA and shared code must not import NFL code. Move shared helpers to src/lib or src/components."),
  },
  {
    files: NFL_FILES,
    rules: banImports("nba", "NFL code must not import NBA code. Move shared helpers to src/lib or src/components."),
  },
);
