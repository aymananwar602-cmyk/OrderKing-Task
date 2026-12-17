import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  test: { env: { EXPO_PUBLIC_API_URL: 'http://localhost:4000' } },
});
