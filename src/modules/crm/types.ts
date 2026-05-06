import type { z } from 'zod';
import type { listQuerySchema } from './records/records.validators';
import type { DbRecord, PaginatedRecords } from '@/platform/catalog/query-builder';

// Inferred query type — parse from req.query via listQuerySchema
export type ListQuery = z.infer<typeof listQuerySchema>;

// Re-export platform types as CRM-level types
export type { DbRecord, PaginatedRecords };
