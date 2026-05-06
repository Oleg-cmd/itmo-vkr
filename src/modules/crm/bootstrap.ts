import type { BootstrapEntityDef } from '@/platform/types';

// 5 fixed CRM directories created at tenant bootstrap.
// System tables (_registry, _field_meta, _comments, _jira_links) are owned by the platform
// layer (tenant-manager.ts) — not redeclared here.
export const CRM_BOOTSTRAP_ENTITIES: BootstrapEntityDef[] = [
  {
    directory: 'companies',
    displayName: 'Companies',
    kind: 'crm',
    isFixed: true,
    columns: [{ name: 'name', type: 'text', notNull: true, displayName: 'Company Name' }],
  },
  {
    directory: 'contacts',
    displayName: 'Contacts',
    kind: 'crm',
    isFixed: true,
    columns: [
      { name: 'first_name', type: 'text', notNull: true, displayName: 'First Name' },
      { name: 'last_name', type: 'text', displayName: 'Last Name' },
      { name: 'email', type: 'text', displayName: 'Email' },
      { name: 'phone', type: 'text', displayName: 'Phone' },
    ],
  },
  {
    directory: 'contracts',
    displayName: 'Contracts',
    kind: 'crm',
    isFixed: true,
    columns: [
      { name: 'title', type: 'text', notNull: true, displayName: 'Title' },
      { name: 'status', type: 'text', defaultValue: "'draft'", displayName: 'Status' },
    ],
  },
  {
    directory: 'products',
    displayName: 'Products',
    kind: 'crm',
    isFixed: true,
    columns: [
      { name: 'name', type: 'text', notNull: true, displayName: 'Product Name' },
      { name: 'sku', type: 'text', displayName: 'SKU' },
    ],
  },
  {
    directory: 'financial_records',
    displayName: 'Financial Records',
    kind: 'crm',
    isFixed: true,
    columns: [
      { name: 'title', type: 'text', notNull: true, displayName: 'Title' },
      { name: 'amount', type: 'numeric', displayName: 'Amount' },
    ],
  },
];
