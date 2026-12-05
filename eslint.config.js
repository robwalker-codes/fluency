import ts from "typescript-eslint";
export default ts.config(...ts.configs.recommended, {
  files: ["**/*.{ts,tsx}"],
  rules: {
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
  },
});
