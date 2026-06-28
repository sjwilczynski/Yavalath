import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**", ".superpowers/**", "apps/web/convex/_generated/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["packages/engine/src/**/*.ts"],
    ignores: ["packages/engine/src/**/*.test.ts"],
    rules: {
      "no-restricted-globals": ["error",
        { name: "process", message: "Engine must stay runtime-agnostic (no Node globals)." },
        { name: "Buffer", message: "Engine must stay runtime-agnostic (no Node globals)." },
        { name: "Date", message: "Engine must be deterministic (no Date)." },
        { name: "crypto", message: "Engine must be deterministic (no crypto)." },
      ],
      "no-restricted-properties": ["error",
        { object: "Math", property: "random", message: "Engine must be deterministic (no Math.random)." },
      ],
    },
  },
  {
    files: ["packages/match/src/**/*.ts"],
    ignores: ["packages/match/src/**/*.test.ts"],
    rules: {
      "no-restricted-globals": ["error",
        { name: "process", message: "Match logic must stay runtime-agnostic (no Node globals)." },
        { name: "Buffer", message: "Match logic must stay runtime-agnostic (no Node globals)." },
        { name: "Date", message: "Match logic must be deterministic (no Date)." },
        { name: "crypto", message: "Match logic must be deterministic (no crypto)." },
      ],
      "no-restricted-properties": ["error",
        { object: "Math", property: "random", message: "Match logic must be deterministic (no Math.random)." },
      ],
    },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
);
