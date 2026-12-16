import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Native flat config exported by eslint-config-next 16 (FlatCompat with
// "next/core-web-vitals" crashes on v16, and `next lint` was removed in Next 16).
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // The codebase uses `any` for API payloads throughout; tighten gradually.
      "@typescript-eslint/no-explicit-any": "warn",
      // New React Compiler advisory rules in eslint-plugin-react-hooks 7. They flag
      // existing fetch-on-mount / setIsMounted effects that work correctly today.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  {
    // CommonJS config files and one-off Node scripts
    files: ["**/*.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "node_modules/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
