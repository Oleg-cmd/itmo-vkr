import 'dotenv/config';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env variable: ${name}`);
  return value;
}

export const config = {
  port: parseInt(process.env['PORT'] ?? '3000', 10),
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  logLevel: process.env['LOG_LEVEL'] ?? 'info',
  fitBypass: process.env['FIT_BYPASS'] === 'true',
  db: {
    host: process.env['DB_HOST'] ?? 'localhost',
    port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
    name: requireEnv('DB_NAME'),
    user: requireEnv('DB_USER'),
    password: process.env['DB_PASSWORD'] ?? '',
  },
  legacyDb: {
    host: process.env['LEGACY_DB_HOST'] ?? '',
    port: parseInt(process.env['LEGACY_DB_PORT'] ?? '5432', 10),
    name: process.env['LEGACY_DB_NAME'] ?? '',
    user: process.env['LEGACY_DB_USER'] ?? '',
    password: process.env['LEGACY_DB_PASSWORD'] ?? '',
  },
  jira: {
    // When true, skip actual Jira API calls (dev / test mode)
    bypass: process.env['JIRA_BYPASS'] === 'true',
    // OAuth 2.0 (3LO) access token for backend→Jira calls
    accessToken: process.env['JIRA_ACCESS_TOKEN'] ?? '',
  },
} as const;

export type Config = typeof config;
