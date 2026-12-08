import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // the build cache kept out of iCloud (.next links to .next.nosync), and an old copy waiting to be deleted
    ".next*.nosync/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The Parakeet sidecar's Python packages (some ship their own .js files)
    "stt-server/**",
  ]),
]);

export default eslintConfig;
