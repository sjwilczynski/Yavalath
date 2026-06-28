import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**", ".superpowers/**"] },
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
);
