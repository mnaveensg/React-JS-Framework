import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      DB_ENABLED: 'false',
      DB_SERVER: 'localhost',
      DB_NAME: 'test',
      DB_USER: 'test',
      DB_PASSWORD: 'test',
      JWT_ACCESS_SECRET: 'test-access-secret-test-access-secret-0123',
      JWT_REFRESH_SECRET: 'test-refresh-secret-test-refresh-secret-01',
      BCRYPT_COST: '10',
    },
  },
});
