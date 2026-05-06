import { classifyEntities } from '@/modules/crm/migration/transformers/entity-mapper';
import type { LegacyEntity } from '@/modules/crm/migration/legacy/legacy.types';

function makeEntity(overrides: Partial<LegacyEntity> & { id: number; name: string }): LegacyEntity {
  return { clientKey: 'test', list: null, multiselect: null, ...overrides };
}

describe('classifyEntities', () => {
  it('maps known CRM entities to existing tables', () => {
    const entities = [
      makeEntity({ id: 1, name: 'company' }),
      makeEntity({ id: 2, name: 'contact' }),
      makeEntity({ id: 3, name: 'tx' }),
    ];

    const result = classifyEntities(entities);

    expect(result).toHaveLength(3);
    expect(result[0]).toEqual(expect.objectContaining({ targetDirectory: 'companies', action: 'use_existing' }));
    expect(result[1]).toEqual(expect.objectContaining({ targetDirectory: 'contacts', action: 'use_existing' }));
    expect(result[2]).toEqual(expect.objectContaining({ targetDirectory: 'contracts', action: 'use_existing' }));
  });

  it('classifies list entities as list action', () => {
    const entities = [makeEntity({ id: 10, name: 'Status Options', list: true, multiselect: false })];
    const result = classifyEntities(entities);

    expect(result[0]!.action).toBe('list');
  });

  it('creates new directory for custom entities', () => {
    const entities = [makeEntity({ id: 20, name: 'projects', list: false })];
    const result = classifyEntities(entities);

    expect(result[0]).toEqual(expect.objectContaining({
      targetDirectory: 'projects',
      action: 'create_directory',
      kind: 'custom',
    }));
  });

  it('derives safe table names from entity names', () => {
    const entities = [makeEntity({ id: 30, name: 'My Custom Entity!', list: false })];
    const result = classifyEntities(entities);

    expect(result[0]!.targetDirectory).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it('handles case-insensitive matching for known entities', () => {
    const entities = [makeEntity({ id: 1, name: 'Company' })];
    const result = classifyEntities(entities);

    expect(result[0]!.action).toBe('use_existing');
    expect(result[0]!.targetDirectory).toBe('companies');
  });
});
