import type { Router } from 'express';
import type { PoolClient } from 'pg';
import type { Result } from '@/utils/result';

// -- Route registration --

export type MiddlewareType = 'public' | 'authenticated' | 'tenant';

export interface RouteDefinition {
  path: string;
  router: Router;
  middlewareType: MiddlewareType;
}

// -- Column definition for bootstrap entities --

export type ColumnType =
  | 'text'
  | 'integer'
  | 'bigint'
  | 'numeric'
  | 'boolean'
  | 'date'
  | 'timestamptz'
  | 'jsonb';

export interface ColumnDef {
  name: string;
  type: ColumnType;
  notNull?: boolean;
  defaultValue?: string;
  displayName?: string;
}

// -- Bootstrap entity: what a module creates at tenant init --

export interface BootstrapEntityDef {
  directory: string;
  displayName: string;
  kind: string;
  columns: ColumnDef[];
  isFixed: boolean;
}

// -- EntityReference: universal pointer to any entity in any module --

export interface EntityReference {
  module: string;
  directory: string;
  recordId: number;
}

export interface ResolvedEntity {
  ref: EntityReference;
  displayName: string;
  displayFields: Record<string, unknown>;
}

// -- Platform events --

export interface PlatformEvent {
  type: string;
  module: string;
  directory: string;
  recordId?: number;
  cloudId: string;
  payload?: Record<string, unknown>;
  timestamp: Date;
}

export interface EventSubscription {
  eventType: string;
  handler: (event: PlatformEvent) => Promise<void>;
}

// -- Module contract --

export interface ModuleInterface {
  readonly name: string;
  readonly bootstrapEntities: BootstrapEntityDef[];
  readonly eventSubscriptions: EventSubscription[];

  setupRoutes(services: PlatformServices): RouteDefinition[];

  resolveReference(
    client: PoolClient,
    directory: string,
    recordId: number,
  ): Promise<Result<ResolvedEntity>>;
}

// -- What the platform provides to modules via DI --

export interface PlatformServices {
  withTenantContext: <T>(
    cloudId: string,
    callback: (client: PoolClient) => Promise<T>,
  ) => Promise<T>;

  bootstrapTenant: (cloudId: string) => Promise<void>;

  emit: (event: Omit<PlatformEvent, 'timestamp'>) => void;

  resolveReference: (
    client: PoolClient,
    ref: EntityReference,
  ) => Promise<Result<ResolvedEntity>>;
}
