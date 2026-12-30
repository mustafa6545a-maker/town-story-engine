import { defineConfig } from "vitest/config";
import base from "./vitest.config.ts";
export default defineConfig({
  resolve: base.resolve,
  test: { include: ["tests/db/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000, fileParallelism: false },
});
