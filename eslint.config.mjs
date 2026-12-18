import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // The privileged database client bypasses RLS. Only db/ (RLS wrappers, seed)
      // and admin server code may import it; everything else uses withUser().
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/db/client",
              message: "Use withUser()/withAdmin() from @/db/rls instead of the raw client.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["db/**", "features/admin/server/**", "tests/**"],
    rules: { "no-restricted-imports": "off" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "supabase/**",
    "coverage/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
