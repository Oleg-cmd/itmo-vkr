import { z } from 'zod';

// Filter operators matching FilterOperator in filter-builder.ts
const filterOperatorSchema = z.enum([
  'equals', 'notEquals',
  'contains', 'notContains', 'startsWith', 'endsWith',
  'isEmpty', 'isNotEmpty',
  'gt', 'lt', 'gte', 'lte', 'between',
  'isAnyOf',
]);

const filterConditionSchema = z.object({
  field: z.string().min(1).max(63),
  operator: filterOperatorSchema,
  value: z.unknown().optional(),
});

// Recursive FilterGroup — z.lazy() needed for self-reference
export type FilterGroupInput = {
  logicOperator: 'AND' | 'OR';
  conditions: (z.infer<typeof filterConditionSchema> | FilterGroupInput)[];
};

export const filterGroupSchema: z.ZodType<FilterGroupInput> = z.lazy(() =>
  z.object({
    logicOperator: z.enum(['AND', 'OR']),
    conditions: z.array(z.union([filterConditionSchema, filterGroupSchema])).max(50),
  }),
);

// POST /:dir/query body — full FilterModel with pagination
export const queryBodySchema = z.object({
  filter: filterGroupSchema.optional(),
  page: z.number().int().min(1).optional().default(1),
  limit: z.number().int().min(1).max(100).optional().default(20),
  sort: z.string().min(1).max(63).optional().default('id'),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
});

// Parsed from query string — coerce strings to numbers
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort: z.string().min(1).max(63).optional().default('id'),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
});

// Route param :id — coerce string to number
export const idParamSchema = z.object({
  id: z.coerce.number().int().min(1),
});

// Dynamic record body — structure validated by payload-validator against directory schema
export const dynamicRecordSchema = z.record(z.string(), z.unknown());
