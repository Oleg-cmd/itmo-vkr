import { z } from 'zod';

// Identifier: lowercase letters, digits, underscores; must start with letter; max 63 chars
const identifierSchema = z
  .string()
  .min(1)
  .max(63)
  .regex(/^[a-z][a-z0-9_]*$/, 'Must be lowercase letters, digits, or underscores, starting with a letter');

const COLUMN_TYPES = ['text', 'integer', 'bigint', 'numeric', 'boolean', 'date', 'timestamptz', 'jsonb'] as const;

export const createDirectorySchema = z.object({
  name: identifierSchema,
  displayName: z.string().min(1).max(255),
  kind: z.string().min(1).max(64).optional().default('custom'),
});

export const addFieldSchema = z.object({
  name: identifierSchema,
  type: z.enum(COLUMN_TYPES),
  displayName: z.string().min(1).max(255).optional(),
  notNull: z.boolean().optional(),
  defaultValue: z.string().max(255).optional(),
});

// Relations

export const createFkRelationSchema = z.object({
  type: z.literal('fk'),
  fromDirectory: identifierSchema,
  column: identifierSchema,
  toDirectory: identifierSchema,
});

export const createJunctionSchema = z.object({
  type: z.literal('junction'),
  directoryA: identifierSchema,
  directoryB: identifierSchema,
});

export const createRelationSchema = z.discriminatedUnion('type', [
  createFkRelationSchema,
  createJunctionSchema,
]);

export const deleteRelationSchema = createRelationSchema;

export const updateFieldMetaSchema = z
  .object({
    displayName: z.string().min(1).max(255).optional(),
    sortOrder: z.number().int().min(0).optional(),
    isVisible: z.boolean().optional(),
  })
  .refine(
    (data) => Object.values(data).some((v) => v !== undefined),
    'At least one field must be provided',
  );
