import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "dev-react-refresh",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          return html
            .replace("script-src 'self';", "script-src 'self' 'unsafe-inline';")
            .replace("connect-src 'self';", "connect-src 'self' ws: wss:;");
        },
      },
    },
  ],
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/main.tsx"],
      reporter: ["text", "json-summary", "html"],
      thresholds: {
        statements: 85,
        branches: 85,
        "src/domain/*.ts": { statements: 95, branches: 95 },
        "src/data/backup.ts": { statements: 95, branches: 95 },
      },
    },
  },
});
