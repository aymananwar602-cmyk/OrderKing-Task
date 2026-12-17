import { defineConfig } from 'vitest/config';

// Integration tests share one database, so files run one after another.
export default defineConfig({ test: { fileParallelism: false, testTimeout: 20_000, hookTimeout: 30_000 } });
