import type { z } from 'zod';
import type {
  createDirectorySchema,
  addFieldSchema,
  updateFieldMetaSchema,
  createRelationSchema,
  deleteRelationSchema,
} from './validators/catalog.validators';

// Inferred input types — never duplicate zod schemas manually
export type CreateDirectoryData = z.infer<typeof createDirectorySchema>;
export type AddFieldData = z.infer<typeof addFieldSchema>;
export type UpdateFieldMetaData = z.infer<typeof updateFieldMetaSchema>;
export type CreateRelationData = z.infer<typeof createRelationSchema>;
export type DeleteRelationData = z.infer<typeof deleteRelationSchema>;

// Re-export DAL types as canonical API types — modules may import from platform/catalog
export type { DirectoryInfo, FieldInfo } from '@/platform/catalog/registry-manager';

export interface DirectorySchemaResponse {
  directory: import('@/platform/catalog/registry-manager').DirectoryInfo;
  fields: import('@/platform/catalog/registry-manager').FieldInfo[];
}
