import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./tests/global-setup.js'],
    setupFiles: ['./tests/setup.js'],
    fileParallelism: false,
    hookTimeout: 120_000,
    // The app's session middleware needs a secret, or every request fails with a 500 error.
    env: {
      SESSION_SECRET: 'test-session-secret-not-for-production'
    }
  }
});
