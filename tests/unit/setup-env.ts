// Force-disable FIT bypass for unit tests BEFORE config module loads.
// config.ts runs `import 'dotenv/config'` which would otherwise read FIT_BYPASS=true
// from a local .env and break the normal-mode middleware tests.
process.env['FIT_BYPASS'] = 'false';
process.env['JIRA_BYPASS'] = 'true';

// Provide minimal env vars so config/index.ts doesn't throw during unit tests
process.env['DB_NAME'] = 'test';
process.env['DB_USER'] = 'test';
process.env['DB_PASSWORD'] = 'test';
process.env['LOG_LEVEL'] = 'silent';
