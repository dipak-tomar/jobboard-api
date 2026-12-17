export const config = {
  port: Number(process.env.PORT ?? 3000),
  mysqlUrl: process.env.MYSQL_URL ?? 'mysql://root:root@127.0.0.1:3306/jobboard',
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
  accessTtlSeconds: Number(process.env.ACCESS_TTL_SECONDS ?? 900),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 60),
  rateLimitWindowSeconds: Number(process.env.RATE_LIMIT_WINDOW_SECONDS ?? 60),
  jobsCacheTtlSeconds: Number(process.env.JOBS_CACHE_TTL_SECONDS ?? 60),
};
