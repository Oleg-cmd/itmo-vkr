import type { EntityReference } from '@/platform/types';
import { ok, err, type Result } from '@/utils/result';
import { ErrorCodes } from '@/utils/error-codes';

export function createRef(module: string, directory: string, recordId: number): EntityReference {
  return { module, directory, recordId };
}

// Format: "module:directory:recordId" — storable as TEXT in any column
export function serializeRef(ref: EntityReference): string {
  return `${ref.module}:${ref.directory}:${ref.recordId}`;
}

export function parseRef(serialized: string): Result<EntityReference> {
  const parts = serialized.split(':');
  if (parts.length !== 3) {
    return err(ErrorCodes.VALIDATION_ERROR, `Invalid entity reference format: "${serialized}"`);
  }

  const [module, directory, idStr] = parts;
  const recordId = parseInt(idStr, 10);

  if (!module || !directory || isNaN(recordId)) {
    return err(ErrorCodes.VALIDATION_ERROR, `Invalid entity reference: "${serialized}"`);
  }

  return ok({ module, directory, recordId });
}
