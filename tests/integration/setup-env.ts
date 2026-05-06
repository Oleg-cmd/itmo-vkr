// Load .env first so DB_PORT / DB_PASSWORD / etc. from local docker-compose are picked up.
// dotenv does not override variables already set in the environment.
import 'dotenv/config';

// Provide env vars for integration tests — uses local or docker PostgreSQL
process.env['DB_NAME'] = process.env['DB_NAME'] ?? 'crm_forge';
process.env['DB_USER'] = process.env['DB_USER'] ?? process.env['USER'] ?? 'postgres';
process.env['DB_PASSWORD'] = process.env['DB_PASSWORD'] ?? 'postgres';
process.env['DB_HOST'] = process.env['DB_HOST'] ?? 'localhost';
process.env['DB_PORT'] = process.env['DB_PORT'] ?? '5432';
process.env['LOG_LEVEL'] = 'silent';
process.env['FIT_BYPASS'] = 'true';
process.env['JIRA_BYPASS'] = 'true';
