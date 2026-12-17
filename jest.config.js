process.env.MYSQL_URL ??= 'mysql://root@127.0.0.1:3306/jobboard_test';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6379/15';

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  globalSetup: '<rootDir>/tests/globalSetup.ts',
  testTimeout: 20000,
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: { rootDir: '.', strict: true, esModuleInterop: true, skipLibCheck: true } }] },
};
