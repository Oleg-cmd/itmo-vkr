import 'express';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    cloudId?: string;
    accountId?: string;
    // Set after tenant middleware resolves the schema
    tenantSchema?: string;
    // Set after validation middleware
    validatedBody?: unknown;
  }
}
