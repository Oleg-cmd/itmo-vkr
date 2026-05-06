import type { LegacyEntity } from '../legacy/legacy.types';
import type { EntityMapping } from '../migration.types';
import { createLogger } from '@/utils/logger';

const log = createLogger('entity-mapper');

// Hard mapping for known CRM entities
const KNOWN_ENTITY_MAP: Record<string, string> = {
  company: 'companies',
  contact: 'contacts',
  tx: 'contracts',
};

// Derives a valid PG directory (table) name from a legacy entity name
function deriveDirectoryName(name: string): string {
  let safe = name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+/, '')
    .replace(/_+/g, '_')
    .slice(0, 63);

  // Must start with a letter
  if (safe.length === 0 || !/^[a-z]/.test(safe)) {
    safe = `dir_${safe}`;
  }

  return safe;
}

export function classifyEntities(entities: LegacyEntity[]): EntityMapping[] {
  const mappings: EntityMapping[] = [];
  const usedNames = new Set<string>();

  for (const entity of entities) {
    // Lists are not standalone directories — handled as field types
    if (entity.list) {
      mappings.push({
        legacyEntityId: entity.id,
        legacyName: entity.name,
        targetDirectory: '',
        action: 'list',
        kind: 'custom',
      });
      continue;
    }

    const knownTarget = KNOWN_ENTITY_MAP[entity.name.toLowerCase()];
    if (knownTarget) {
      mappings.push({
        legacyEntityId: entity.id,
        legacyName: entity.name,
        targetDirectory: knownTarget,
        action: 'use_existing',
        kind: 'crm',
      });
      usedNames.add(knownTarget);
      continue;
    }

    // Custom entity — derive directory name
    let directory = deriveDirectoryName(entity.name);

    // Avoid collision with existing fixed directories or already-used names
    if (usedNames.has(directory)) {
      directory = `dir_${directory}`.slice(0, 63);
    }
    usedNames.add(directory);

    mappings.push({
      legacyEntityId: entity.id,
      legacyName: entity.name,
      targetDirectory: directory,
      action: 'create_directory',
      kind: 'custom',
    });

    log.info({ legacyName: entity.name, targetDirectory: directory }, 'Custom entity mapped');
  }

  return mappings;
}

// Build a lookup: legacyEntityId → EntityMapping
export function buildEntityLookup(mappings: EntityMapping[]): Map<number, EntityMapping> {
  return new Map(mappings.map((m) => [m.legacyEntityId, m]));
}
